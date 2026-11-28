"""Sannidhi API.

Round 2 uses demo sign-in: the app sends `X-Demo-User: <user id>` (role switcher).
Real login (Logto) replaces `current_user` later; access rules stay the same.
"""

from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app import alerts as alert_rules
from app.access import Level, Permissions, Role, level_for, permissions
from app.config import get_settings
from app.db import get_db
from app.models import Alert, Call, CarePlan, CircleLink, Member, Observation, User
from app.plan_parser import DAY_ORDER, parse_plan
from app.schemas import (
    AlertOut,
    CallOut,
    CircleOut,
    MemberDetail,
    MemberSummary,
    ObservationIn,
    ObservationOut,
    ParsedPlanOut,
    ParseIn,
    PlanIn,
    PlanOut,
    UserOut,
)

IST = ZoneInfo("Asia/Kolkata")
settings = get_settings()

app = FastAPI(title="Sannidhi API", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in settings.cors_origins.split(",")],
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------- helpers ----------

def current_user(
    x_demo_user: str | None = Header(default=None), db: Session = Depends(get_db)
) -> User:
    if not x_demo_user:
        raise HTTPException(401, "Pick a demo user (X-Demo-User header)")
    user = db.get(User, x_demo_user)
    if not user:
        raise HTTPException(401, "Unknown demo user")
    return user


def _level(db: Session, user: User, member: Member) -> Level:
    circle = {link.user_id: link.access_level for link in member.circle}
    return level_for(
        role=user.role, user_id=user.id, care_lead_id=member.care_lead_id,
        member_user_id=member.user_id, circle_levels=circle,
    )


def _member_or_404(db: Session, user: User, member_id: str) -> tuple[Member, Level, Permissions]:
    member = db.get(Member, member_id)
    if not member:
        raise HTTPException(404, "Member not found")
    level = _level(db, user, member)
    if level == Level.NONE:
        raise HTTPException(404, "Member not found")  # don't reveal existence
    return member, level, permissions(level)


def _recent_calls(db: Session, member_id: str, limit: int = 12) -> list[Call]:
    return list(db.scalars(
        select(Call).where(Call.member_id == member_id)
        .order_by(Call.started_at.desc()).limit(limit)
    ))


def _verdict(calls: list[Call]) -> alert_rules.Verdict:
    return alert_rules.evaluate([
        alert_rules.CallFacts(
            mood=c.mood, meds_taken=c.meds_taken, risk=c.risk, speech_rate=c.speech_rate,
            answered=c.duration_s > 0,
        ) for c in calls
    ])


def _next_call(plan: CarePlan | None) -> str | None:
    if not plan or not plan.days:
        return None
    now = datetime.now(IST)
    hour, minute = (int(x) for x in plan.time.split(":"))
    for offset in range(8):
        day = now + timedelta(days=offset)
        if DAY_ORDER[day.weekday()] in plan.days:
            slot = day.replace(hour=hour, minute=minute, second=0, microsecond=0)
            if slot > now:
                return slot.isoformat()
    return None


def _summary(db: Session, member: Member, level: Level) -> MemberSummary:
    perms = permissions(level)
    calls = _recent_calls(db, member.id)
    verdict = _verdict(calls)
    open_alerts = db.scalar(
        select(func.count()).select_from(Alert)
        .where(Alert.member_id == member.id, Alert.acknowledged_at.is_(None))
    ) or 0
    return MemberSummary(
        id=member.id, name=member.name, preferred_name=member.preferred_name,
        age=member.age, city=member.city,
        condition=member.condition if perms.see_scores or level == Level.FULL else None,
        access_level=level.value,
        status=verdict.status if perms.see_status else None,
        status_reasons=list(verdict.reasons) if perms.see_alert_reason else [],
        last_call_at=calls[0].started_at if calls else None,
        next_call=_next_call(member.plan),
        open_alerts=open_alerts if perms.see_alerts else 0,
    )


def _call_out(call: Call, perms: Permissions) -> CallOut:
    out = CallOut(id=call.id, started_at=call.started_at, duration_s=call.duration_s,
                  channel=call.channel)
    if perms.see_status:
        out.status = call.status
    if perms.see_summaries:
        out.summary = call.summary
    if perms.see_scores:
        out.mood, out.sleep_hours, out.meds_taken = call.mood, call.sleep_hours, call.meds_taken
    if perms.see_speech_markers:
        out.speech_rate, out.pause_ratio = call.speech_rate, call.pause_ratio
    if perms.see_transcripts:
        out.transcript, out.key_quote = call.transcript, call.key_quote
    return out


def _visible_members(db: Session, user: User) -> list[tuple[Member, Level]]:
    if user.role == Role.CARE_LEAD:
        members = db.scalars(select(Member).where(Member.care_lead_id == user.id))
    elif user.role == Role.CARE_CIRCLE:
        members = db.scalars(
            select(Member).join(CircleLink).where(CircleLink.user_id == user.id)
        )
    else:
        members = db.scalars(select(Member).where(Member.user_id == user.id))
    return [(m, _level(db, user, m)) for m in members.unique()]


# ---------- routes ----------

@app.get("/api/health")
def health() -> dict:
    return {"ok": True, "mode": "live" if settings.live_ai else "demo"}


@app.get("/api/demo/users", response_model=list[UserOut])
def demo_users(db: Session = Depends(get_db)) -> list[User]:
    order = {Role.CARE_LEAD: 0, Role.CARE_CIRCLE: 1, Role.MEMBER: 2}
    return sorted(db.scalars(select(User)), key=lambda u: (order.get(u.role, 9), u.name))


@app.get("/api/me", response_model=UserOut)
def me(user: User = Depends(current_user)) -> User:
    return user


@app.get("/api/members", response_model=list[MemberSummary])
def list_members(user: User = Depends(current_user), db: Session = Depends(get_db)):
    rank = {"red": 0, "amber": 1, "green": 2, None: 3}
    items = [_summary(db, m, lvl) for m, lvl in _visible_members(db, user)]
    return sorted(items, key=lambda s: (rank.get(s.status, 3), s.name))  # attention first


@app.get("/api/members/{member_id}", response_model=MemberDetail)
def get_member(member_id: str, user: User = Depends(current_user),
               db: Session = Depends(get_db)):
    member, level, perms = _member_or_404(db, user, member_id)
    lead = db.get(User, member.care_lead_id)
    plan = member.plan
    return MemberDetail(
        **_summary(db, member, level).model_dump(),
        language=member.language,
        needs=member.needs if level in (Level.FULL, Level.PRIMARY) else [],
        care_lead=UserOut.model_validate(lead, from_attributes=True),
        circle=[
            CircleOut(user_id=link.user_id, name=link.user.name, relation=link.relation,
                      access_level=link.access_level)
            for link in member.circle
        ] if level in (Level.FULL, Level.PRIMARY, Level.SELF) else [],
        plan=PlanOut.model_validate(plan, from_attributes=True)
        if plan and (perms.edit_plan or level == Level.SELF) else None,
        permissions=perms.__dict__,
    )


@app.get("/api/members/{member_id}/calls", response_model=list[CallOut])
def member_calls(member_id: str, days: int = 30, user: User = Depends(current_user),
                 db: Session = Depends(get_db)):
    member, _, perms = _member_or_404(db, user, member_id)
    since = datetime.now(UTC) - timedelta(days=days)
    calls = db.scalars(
        select(Call).where(Call.member_id == member.id, Call.started_at >= since)
        .order_by(Call.started_at.desc())
    )
    return [_call_out(c, perms) for c in calls]


@app.get("/api/calls/{call_id}", response_model=CallOut)
def get_call(call_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    call = db.get(Call, call_id)
    if not call:
        raise HTTPException(404, "Call not found")
    _, _, perms = _member_or_404(db, user, call.member_id)
    return _call_out(call, perms)


@app.get("/api/alerts", response_model=list[AlertOut])
def list_alerts(user: User = Depends(current_user), db: Session = Depends(get_db)):
    out: list[AlertOut] = []
    for member, level in _visible_members(db, user):
        perms = permissions(level)
        if not perms.see_alerts:
            continue
        for a in db.scalars(select(Alert).where(Alert.member_id == member.id)):
            out.append(AlertOut(
                id=a.id, member_id=member.id, member_name=member.preferred_name,
                level=a.level, message=a.reason if perms.see_alert_reason else a.family_message,
                created_at=a.created_at, acknowledged=a.acknowledged_at is not None,
            ))
    return sorted(out, key=lambda a: (a.acknowledged, -a.created_at.timestamp()))


@app.post("/api/alerts/{alert_id}/ack", status_code=204)
def ack_alert(alert_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    alert = db.get(Alert, alert_id)
    if not alert:
        raise HTTPException(404, "Alert not found")
    _, _, perms = _member_or_404(db, user, alert.member_id)
    if not perms.see_alerts:
        raise HTTPException(404, "Alert not found")
    if alert.acknowledged_at is None:
        alert.acknowledged_by, alert.acknowledged_at = user.id, datetime.now(UTC)
        db.commit()


@app.post("/api/plan/parse", response_model=ParsedPlanOut)
def parse(body: ParseIn, user: User = Depends(current_user)):
    parsed = parse_plan(body.dictation)
    return ParsedPlanOut(**parsed.__dict__)


@app.put("/api/members/{member_id}/plan", response_model=PlanOut)
def save_plan(member_id: str, body: PlanIn, user: User = Depends(current_user),
              db: Session = Depends(get_db)):
    member, _, perms = _member_or_404(db, user, member_id)
    if not perms.edit_plan:
        raise HTTPException(403, "You can't change this care plan")
    if not body.days or any(d not in DAY_ORDER for d in body.days):
        raise HTTPException(422, "Pick at least one valid day")
    plan = member.plan or CarePlan(member_id=member.id)
    plan.dictation, plan.days, plan.time = body.dictation, body.days, body.time
    plan.language, plan.topics, plan.alert_rule = body.language, body.topics, body.alert_rule
    plan.updated_at = datetime.now(UTC)
    db.add(plan)
    db.commit()
    return plan


@app.get("/api/members/{member_id}/observations", response_model=list[ObservationOut])
def list_observations(member_id: str, user: User = Depends(current_user),
                      db: Session = Depends(get_db)):
    member, level, _ = _member_or_404(db, user, member_id)
    query = select(Observation).where(Observation.member_id == member.id)
    if level not in (Level.FULL, Level.PRIMARY):
        query = query.where(Observation.author_id == user.id)  # only your own notes
    rows = db.scalars(query.order_by(Observation.created_at.desc()))
    return [ObservationOut(id=o.id, author_name=db.get(User, o.author_id).name, text=o.text,
                           created_at=o.created_at) for o in rows]


@app.post("/api/members/{member_id}/observations", response_model=ObservationOut,
          status_code=201)
def add_observation(member_id: str, body: ObservationIn, user: User = Depends(current_user),
                    db: Session = Depends(get_db)):
    member, _, perms = _member_or_404(db, user, member_id)
    if not perms.add_observation:
        raise HTTPException(403, "You can't add notes for this member")
    text = body.text.strip()
    if not text:
        raise HTTPException(422, "Write or dictate a note first")
    obs = Observation(member_id=member.id, author_id=user.id, text=text)
    db.add(obs)
    db.commit()
    return ObservationOut(id=obs.id, author_name=user.name, text=obs.text,
                          created_at=obs.created_at)
