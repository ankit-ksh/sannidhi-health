"""Scheduled check-ins: at the care plan's time, Sannidhi rings the member in the app.

There is no phone network yet (that is Exotel, later): the member's app asks every few
seconds whether a check-in is due, and shows "Sannidhi is calling" while one is. Each plan
slot gets one ScheduledRing, kept up to date lazily whenever it is asked about:

- the slot's time comes: ringing, for RING_WINDOW
- they answer: answered; they decline: declined
- nobody answers within the window: missed (also when the app was not open at all)
- they rang Sannidhi themselves around that time: answered (no second call)

Slots before the plan was last saved never ring: a new plan starts fresh, and a ring
still going for the old time stops.
"""

from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth import current_user
from app.db import get_db
from app.models import Call, CarePlan, Member, ScheduledRing, User
from app.plan_parser import DAY_ORDER
from app.schemas import UtcDateTime

IST = ZoneInfo("Asia/Kolkata")
RING_WINDOW = timedelta(minutes=10)  # rings this long after the plan's time, then missed
LOOKBACK = timedelta(days=7)  # how far back missed check-ins are filled in

router = APIRouter(prefix="/api/schedule", tags=["schedule"])


def _aware(t: datetime) -> datetime:
    """SQLite drops the timezone; every stored time is UTC."""
    return t.replace(tzinfo=UTC) if t.tzinfo is None else t


def slots(plan: CarePlan, after: datetime, until: datetime) -> list[datetime]:
    """The plan's check-in times (UTC) with after < slot <= until. Times are India time."""
    if not plan.days:
        return []
    hour, minute = (int(x) for x in plan.time.split(":"))
    day = after.astimezone(IST).date()
    last = until.astimezone(IST).date()
    out = []
    while day <= last:
        if DAY_ORDER[day.weekday()] in plan.days:
            slot = datetime(day.year, day.month, day.day, hour, minute, tzinfo=IST)
            if after < slot <= until:
                out.append(slot.astimezone(UTC))
        day += timedelta(days=1)
    return out


def sweep(db: Session, member: Member, now: datetime | None = None) -> ScheduledRing | None:
    """Bring the member's rings up to date; the one ringing now, if any."""
    plan = member.plan
    if not plan or not plan.days:
        return None
    now = now or datetime.now(UTC)
    since = max(now - LOOKBACK, _aware(plan.updated_at))
    have = {_aware(r.slot): r for r in db.scalars(
        select(ScheduledRing).where(ScheduledRing.member_id == member.id,
                                    ScheduledRing.slot > since - RING_WINDOW))}
    calls = [_aware(t) for t in db.scalars(
        select(Call.started_at).where(Call.member_id == member.id,
                                      Call.started_at > since - RING_WINDOW))]
    due = slots(plan, since, now)
    # Still ringing for a time the plan no longer has (it was changed meanwhile): stop.
    for old in db.scalars(select(ScheduledRing).where(ScheduledRing.member_id == member.id,
                                                      ScheduledRing.outcome == "ringing")):
        slot = _aware(old.slot)
        if slot in due:
            continue
        if now >= slot + RING_WINDOW:
            old.outcome, old.updated_at = "missed", now
        else:
            db.delete(old)
            have.pop(slot, None)
    ringing = None
    for slot in due:
        talked = any(slot - RING_WINDOW <= t < slot + RING_WINDOW for t in calls)
        ring = have.get(slot)
        if ring is None:
            ring = ScheduledRing(member_id=member.id, slot=slot, updated_at=now)
            db.add(ring)
        elif ring.outcome != "ringing":
            continue
        if talked:
            ring.outcome = "answered"
        elif now >= slot + RING_WINDOW:
            ring.outcome = "missed"
        else:
            ring.outcome = "ringing"
            ringing = ring
        ring.updated_at = now
    db.commit()
    return ringing


def _own_member(db: Session, user: User) -> Member | None:
    return db.scalars(select(Member).where(Member.user_id == user.id)).first()


class DueRing(BaseModel):
    id: int
    member_id: str
    slot: UtcDateTime


@router.get("/due", response_model=DueRing | None)
def due(user: User = Depends(current_user), db: Session = Depends(get_db)) -> DueRing | None:
    """For a member: the check-in ringing now (None most of the time)."""
    member = _own_member(db, user)
    ring = sweep(db, member) if member else None
    return DueRing(id=ring.id, member_id=ring.member_id, slot=ring.slot) if ring else None


def _answer(db: Session, user: User, ring_id: int, outcome: str) -> None:
    ring = db.get(ScheduledRing, ring_id)
    member = _own_member(db, user)
    if not ring or not member or ring.member_id != member.id:
        raise HTTPException(404, "No such check-in")
    if ring.outcome == "ringing":
        ring.outcome = outcome
        ring.updated_at = datetime.now(UTC)
        db.commit()


@router.post("/{ring_id}/answer", status_code=204)
def answer(ring_id: int, user: User = Depends(current_user),
           db: Session = Depends(get_db)) -> None:
    _answer(db, user, ring_id, "answered")


@router.post("/{ring_id}/decline", status_code=204)
def decline(ring_id: int, user: User = Depends(current_user),
            db: Session = Depends(get_db)) -> None:
    _answer(db, user, ring_id, "declined")
