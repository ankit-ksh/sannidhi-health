"""Calls between people, and everyone's personal call log.

In the app, a call is WebRTC between two browsers. This API only passes the two session
descriptions along (one offer, one answer, each with its network candidates included), so
there is no live connection to keep: both sides poll, like the chat. The sound itself goes
browser to browser and never through this server.

Someone with no internet or a basic phone is reached on their phone instead ("reach_by":
"phone"): the app opens the dialer and logs that the call was made.
"""

from datetime import UTC, datetime, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.access import Level, Role
from app.auth import access_level, current_user
from app.db import get_db
from app.i18n import Lang, LocalText, localize, request_lang
from app.models import Call, Member, PersonCall, ScheduledRing, User
from app.paging import Page, PageParams, page_params
from app.schedule import sweep
from app.schemas import UtcDateTime

router = APIRouter(prefix="/api/talk", tags=["talk"])

RING_S = 40  # unanswered after this long: missed
MAX_SDP = 20_000


# ---------- who can call whom ----------

class Contact(BaseModel):
    user_id: str
    name: LocalText
    role: str
    about: LocalText  # the member who connects you, e.g. "Ravi Sharma"
    relation: LocalText  # "Care Lead", "Mother", "Member"
    reach_by: str
    phone: str | None = None  # only for people reached on their phone


def _my_members(db: Session, user: User) -> list[Member]:
    return [m for m in db.scalars(select(Member).order_by(Member.name))
            if access_level(user, m) != Level.NONE]


def _contacts(db: Session, user: User) -> dict[str, Contact]:
    """Everyone who looks after the same people as you (or after you): the member, their
    Care Lead and their circle. The member and their circle can always call each other and
    the Care Lead can call anyone; who may call the Care Lead is set in the care plan."""
    out: dict[str, Contact] = {}
    for m in _my_members(db, user):
        blocked = m.plan.no_calls_to_lead if m.plan else []
        people: list[tuple[str, str]] = (
            [] if user.id in blocked else [(m.care_lead_id, "Care Lead")])
        people += [(c.user_id, c.relation) for c in m.circle]
        if m.user_id:
            people.append((m.user_id, "Member"))
        for uid, relation in people:
            if uid == user.id or uid in out:
                continue
            u = db.get(User, uid)
            if u:
                out[uid] = Contact(user_id=u.id, name=u.name, role=u.role, about=m.name,
                                   relation=relation, reach_by=u.reach_by,
                                   phone=u.phone if u.reach_by == "phone" else None)
    return out


@router.get("/contacts", response_model=list[Contact])
def contacts(user: User = Depends(current_user), db: Session = Depends(get_db)):
    return sorted(_contacts(db, user).values(), key=lambda c: localize(c.name))


# ---------- how you are reached ----------

class Reach(BaseModel):
    reach_by: Literal["app", "phone"]
    phone: str = Field("", max_length=20)


@router.get("/me", response_model=Reach)
def my_reach(user: User = Depends(current_user)):
    return Reach(reach_by=user.reach_by if user.reach_by in ("app", "phone") else "app",
                 phone=user.phone)


@router.put("/me", response_model=Reach)
def set_my_reach(body: Reach, user: User = Depends(current_user),
                 db: Session = Depends(get_db)):
    phone = body.phone.strip()
    if body.reach_by == "phone" and len([c for c in phone if c.isdigit()]) < 10:
        raise HTTPException(422, "Add a phone number to be reached on your phone")
    user.reach_by, user.phone = body.reach_by, phone
    db.commit()
    return Reach(reach_by=user.reach_by, phone=user.phone)


# ---------- one call ----------

class StartIn(BaseModel):
    to: str
    offer: str = Field("", max_length=MAX_SDP)


class SignalIn(BaseModel):
    answer: str = Field(max_length=MAX_SDP)


class TalkOut(BaseModel):
    id: int
    channel: str
    status: str
    caller_id: str
    caller_name: LocalText
    callee_id: str
    callee_name: LocalText
    created_at: UtcDateTime
    answered_at: UtcDateTime | None = None
    ended_at: UtcDateTime | None = None
    offer: str | None = None  # for the person being called
    answer: str | None = None  # for the caller
    tel: str | None = None  # phone calls: the number to dial


def _now() -> datetime:
    return datetime.now(UTC)


def _aware(t: datetime) -> datetime:
    return t.replace(tzinfo=UTC) if t.tzinfo is None else t


def _expire(db: Session) -> None:
    """Calls nobody picked up in time are missed."""
    cutoff = _now() - timedelta(seconds=RING_S)
    for c in db.scalars(select(PersonCall).where(PersonCall.status == "ringing")):
        if _aware(c.created_at) < cutoff:
            c.status, c.ended_at = "missed", _now()
    db.commit()


def _out(c: PersonCall, me: User) -> TalkOut:
    return TalkOut(
        id=c.id, channel=c.channel, status=c.status,
        caller_id=c.caller_id, caller_name=c.caller.name,
        callee_id=c.callee_id, callee_name=c.callee.name,
        created_at=c.created_at, answered_at=c.answered_at, ended_at=c.ended_at,
        offer=c.offer or None if me.id == c.callee_id else None,
        answer=c.answer or None if me.id == c.caller_id else None,
        tel=c.callee.phone if c.channel == "phone" else None,
    )


def _mine(db: Session, user: User, call_id: int) -> PersonCall:
    c = db.get(PersonCall, call_id)
    if not c or user.id not in (c.caller_id, c.callee_id):
        raise HTTPException(404, "Call not found")
    return c


@router.post("/calls", response_model=TalkOut, status_code=201)
def start(body: StartIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Ring someone in the app (send the WebRTC offer), or log a call to their phone."""
    contact = _contacts(db, user).get(body.to)
    if not contact:
        raise HTTPException(404, "You can only call people who look after the same member")
    if contact.reach_by == "phone":
        c = PersonCall(caller_id=user.id, callee_id=body.to, channel="phone", status="dialed")
    else:
        if not body.offer:
            raise HTTPException(422, "An in-app call needs the WebRTC offer")
        c = PersonCall(caller_id=user.id, callee_id=body.to, channel="app", status="ringing",
                       offer=body.offer)
    db.add(c)
    db.commit()
    return _out(c, user)


@router.get("/incoming", response_model=list[TalkOut])
def incoming(user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Someone ringing you right now (the app checks every few seconds)."""
    _expire(db)
    rows = db.scalars(select(PersonCall).where(
        PersonCall.callee_id == user.id, PersonCall.status == "ringing",
    ).order_by(PersonCall.created_at.desc()))
    return [_out(c, user) for c in rows]


@router.get("/calls/{call_id}", response_model=TalkOut)
def get_call(call_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    _expire(db)
    return _out(_mine(db, user, call_id), user)


@router.post("/calls/{call_id}/answer", response_model=TalkOut)
def answer(call_id: int, body: SignalIn, user: User = Depends(current_user),
           db: Session = Depends(get_db)):
    _expire(db)
    c = _mine(db, user, call_id)
    if c.callee_id != user.id or c.status != "ringing":
        raise HTTPException(409, "This call is no longer ringing")
    c.answer, c.status, c.answered_at = body.answer, "accepted", _now()
    db.commit()
    return _out(c, user)


@router.post("/calls/{call_id}/decline", response_model=TalkOut)
def decline(call_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    c = _mine(db, user, call_id)
    if c.callee_id == user.id and c.status == "ringing":
        c.status, c.ended_at = "declined", _now()
        db.commit()
    return _out(c, user)


@router.post("/calls/{call_id}/end", response_model=TalkOut)
def end(call_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Hang up. Before it is answered, the caller cancelling makes it a missed call."""
    c = _mine(db, user, call_id)
    if c.status == "ringing":
        c.status = "missed" if user.id == c.caller_id else "declined"
        c.ended_at = _now()
    elif c.status == "accepted":
        c.status, c.ended_at = "ended", _now()
    db.commit()
    return _out(c, user)


# ---------- the personal call log ----------

class LogItem(BaseModel):
    kind: Literal["person", "sannidhi"]
    id: int
    at: UtcDateTime
    direction: Literal["outgoing", "incoming"]
    other_id: str | None  # who to call back (None: Sannidhi)
    other_name: LocalText
    other_relation: LocalText = ""
    channel: str  # app | phone
    outcome: str  # answered | missed | declined | dialed | ringing
    duration_s: int | None = None
    check_in_status: str | None = None  # Sannidhi calls: how the member was doing
    summary: str | None = None


def _person_item(c: PersonCall, me: User, names: dict[str, Contact]) -> LogItem:
    outgoing = c.caller_id == me.id
    other = c.callee if outgoing else c.caller
    outcome = {"accepted": "answered", "ended": "answered", "missed": "missed",
               "declined": "declined", "dialed": "dialed",
               "ringing": "ringing"}.get(c.status, c.status)
    duration = None
    if c.answered_at and c.ended_at:
        duration = int((_aware(c.ended_at) - _aware(c.answered_at)).total_seconds())
    contact = names.get(other.id)
    return LogItem(kind="person", id=c.id, at=c.created_at,
                   direction="outgoing" if outgoing else "incoming",
                   other_id=other.id, other_name=other.name,
                   other_relation=contact.relation if contact else "",
                   channel=c.channel, outcome=outcome, duration_s=duration)


def _keep(i: LogItem, q: str | None, direction: str | None, result: str | None,
          kind: str | None) -> bool:
    if direction and i.direction != direction:
        return False
    if kind and i.kind != kind:
        return False
    if result == "answered" and i.outcome != "answered":
        return False
    if result == "missed" and i.outcome not in ("missed", "declined"):
        return False
    if result == "phone" and i.channel != "phone":
        return False
    if q:
        text = f"{i.other_name} {i.other_relation} {i.summary or ''}".casefold()
        return q.strip().casefold() in text
    return True


@router.get("/log", response_model=Page[LogItem])
def call_log(q: str | None = None, direction: str | None = None, result: str | None = None,
             kind: str | None = None, p: PageParams = Depends(page_params),
             user: User = Depends(current_user), db: Session = Depends(get_db),
             lang: Lang = Depends(request_lang)):
    """Only the calls you were on, newest first: calls with other people, and for a
    member also their calls with Sannidhi. Search by who (or what was said); filter by
    direction, result (answered / missed / phone) and kind (person / sannidhi)."""
    _expire(db)
    names = _contacts(db, user)
    items = [_person_item(c, user, names) for c in db.scalars(select(PersonCall).where(
        or_(PersonCall.caller_id == user.id, PersonCall.callee_id == user.id)))]
    if user.role == Role.MEMBER:
        mine = [m.id for m in db.scalars(select(Member).where(Member.user_id == user.id))]
        for c in db.scalars(select(Call).where(Call.member_id.in_(mine))):
            items.append(LogItem(
                kind="sannidhi", id=c.id, at=c.started_at,
                # From the member's side: Sannidhi ringing them is an incoming call.
                direction="incoming" if c.direction == "outgoing" else "outgoing",
                other_id=None, other_name="Sannidhi", channel=c.channel, outcome="answered",
                duration_s=c.duration_s, check_in_status=c.status,
                summary=(c.summary_hi or c.summary) if lang == "hi" else c.summary))
        # Scheduled check-ins they declined or missed (answered ones are the calls above).
        for m in db.scalars(select(Member).where(Member.id.in_(mine))):
            sweep(db, m)
        for r in db.scalars(select(ScheduledRing).where(
                ScheduledRing.member_id.in_(mine),
                ScheduledRing.outcome.in_(("missed", "declined")))):
            items.append(LogItem(
                kind="sannidhi", id=-r.id, at=r.slot, direction="incoming", other_id=None,
                other_name="Sannidhi", channel="app", outcome=r.outcome))
    items = [i for i in items if _keep(i, q, direction, result, kind)]
    items.sort(key=lambda i: _aware(i.at), reverse=True)
    start = (p.page - 1) * p.size
    return Page(items=items[start:start + p.size], total=len(items), page=p.page, size=p.size)


