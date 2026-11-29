"""Sannidhi API.

Sign-in and access checks live in app.auth; live calls in app.calls.
"""

from datetime import UTC, date, datetime, time, timedelta
from uuid import uuid4
from zoneinfo import ZoneInfo

from fastapi import Depends, FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sqlalchemy import case, func, or_, select
from sqlalchemy.orm import Session

from app import alerts as alert_rules
from app import llm, summary
from app.access import Level, Permissions, Role, permissions
from app.auth import access_level, current_user, member_access
from app.calls import router as calls_router
from app.chat import router as chat_router
from app.config import get_settings
from app.db import get_db
from app.i18n import Lang, current_lang, localize, parse_lang, request_lang
from app.models import Alert, Call, CarePlan, CircleLink, Member, Observation, User
from app.paging import Page, PageParams, list_page, matches, page_params, split, sql_page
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
app.include_router(calls_router)
app.include_router(chat_router)


@app.middleware("http")
async def viewer_language(request: Request, call_next):
    """Response models localise names through this (see app.i18n.LocalText)."""
    token = current_lang.set(parse_lang(request.headers.get("accept-language")))
    try:
        return await call_next(request)
    finally:
        current_lang.reset(token)


# ---------- helpers ----------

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


def _summary(db: Session, member: Member, level: Level, lang: Lang) -> MemberSummary:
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
        status_reasons=verdict.reason_texts(lang) if perms.see_alert_reason else [],
        last_call_at=calls[0].started_at if calls else None,
        next_call=_next_call(member.plan),
        open_alerts=open_alerts if perms.see_alerts else 0,
    )


def _call_out(call: Call, perms: Permissions, lang: Lang,
              member: Member | None = None) -> CallOut:
    member = member or call.member
    out = CallOut(id=call.id, member_id=call.member_id, member_name=member.name,
                  started_at=call.started_at, duration_s=call.duration_s,
                  channel=call.channel, direction=call.direction)
    if perms.see_status:
        out.status = call.status
    if perms.see_summaries:
        out.summary = (call.summary_hi or call.summary) if lang == "hi" else call.summary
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
    return [(m, access_level(user, m)) for m in members.unique()]


# ---------- routes ----------

@app.get("/api/health")
def health() -> dict:
    return {"ok": True, "mode": "live" if settings.live_ai else "demo", **llm.describe()}


@app.get("/api/demo/users", response_model=list[UserOut])
def demo_users(db: Session = Depends(get_db)) -> list[User]:
    order = {Role.CARE_LEAD: 0, Role.CARE_CIRCLE: 1, Role.MEMBER: 2}
    return sorted(db.scalars(select(User)), key=lambda u: (order.get(u.role, 9), u.name))


@app.get("/api/me", response_model=UserOut)
def me(user: User = Depends(current_user)) -> User:
    return user


def _member_texts(m: Member) -> list[str | None]:
    """What a member search looks at, in every language we show."""
    fields = [m.name, m.preferred_name, m.city, m.condition]
    return [*fields, *(localize(f, "hi") for f in fields if f)]


@app.get("/api/members", response_model=Page[MemberSummary])
def list_members(q: str | None = None, status: str | None = None, sort: str = "attention",
                 desc: bool = False, p: PageParams = Depends(page_params),
                 user: User = Depends(current_user), db: Session = Depends(get_db),
                 lang: Lang = Depends(request_lang)):
    """Search by name, city or condition; filter by status ("red,amber"); sort; page.

    Status is computed from recent calls, so filtering happens after it is worked out.
    Fine at the scale of one caseload; store status on the member when that grows.
    """
    wanted = split(status)
    items = []
    for m, level in _visible_members(db, user):
        if not matches(q, *_member_texts(m)):
            continue
        summary = _summary(db, m, level, lang)
        if wanted and (summary.status or "none") not in wanted:
            continue
        items.append(summary)
    rank = {"red": 0, "amber": 1, "green": 2}
    keys = {
        "attention": lambda x: (rank.get(x.status, 3), localize(x.name, lang)),
        "name": lambda x: localize(x.name, lang),
        "last_call": lambda x: x.last_call_at.timestamp() if x.last_call_at else 0,
        "alerts": lambda x: x.open_alerts,
    }
    if sort not in keys:
        raise HTTPException(422, f"sort must be one of {', '.join(keys)}")
    items.sort(key=keys[sort], reverse=desc)
    page, total = list_page(items, p)
    return Page(items=page, total=total, page=p.page, size=p.size)


class Overview(BaseModel):
    total: int
    red: int
    amber: int
    green: int


@app.get("/api/members/overview", response_model=Overview)
def members_overview(user: User = Depends(current_user), db: Session = Depends(get_db),
                     lang: Lang = Depends(request_lang)):
    """How many people are urgent, need attention, are okay (for home pages)."""
    statuses = [_summary(db, m, level, lang).status for m, level in _visible_members(db, user)]
    return Overview(total=len(statuses), red=statuses.count("red"),
                    amber=statuses.count("amber"), green=statuses.count("green"))


@app.get("/api/members/{member_id}", response_model=MemberDetail)
def get_member(member_id: str, user: User = Depends(current_user),
               db: Session = Depends(get_db), lang: Lang = Depends(request_lang)):
    member, level, perms = member_access(db, user, member_id)
    lead = db.get(User, member.care_lead_id)
    plan = member.plan
    return MemberDetail(
        **_summary(db, member, level, lang).model_dump(),
        language=member.language,
        needs=member.needs if level in (Level.FULL, Level.PRIMARY) else [],
        care_lead=UserOut.model_validate(lead, from_attributes=True),
        circle=_circle_out(member) if level in (Level.FULL, Level.PRIMARY, Level.SELF) else [],
        plan=PlanOut.model_validate(plan, from_attributes=True)
        if plan and (perms.edit_plan or level == Level.SELF) else None,
        permissions=perms.__dict__,
    )


@app.get("/api/members/{member_id}/calls", response_model=Page[CallOut])
def member_calls(member_id: str, q: str | None = None, status: str | None = None,
                 channel: str | None = None, desc: bool = True,
                 p: PageParams = Depends(page_params), user: User = Depends(current_user),
                 db: Session = Depends(get_db), lang: Lang = Depends(request_lang)):
    """Every call for this member, newest first; search the summaries, filter, page."""
    member, _, perms = member_access(db, user, member_id)
    stmt = select(Call).where(Call.member_id == member.id)
    if (statuses := split(status)) and perms.see_status:
        stmt = stmt.where(Call.status.in_(statuses))
    if channels := split(channel):
        stmt = stmt.where(Call.channel.in_(channels))
    if q and q.strip() and perms.see_summaries:
        like = f"%{q.strip()}%"
        stmt = stmt.where(or_(Call.summary.ilike(like), Call.summary_hi.ilike(like)))
    order = Call.started_at.desc() if desc else Call.started_at.asc()
    rows, total = sql_page(db, stmt.order_by(order, Call.id.desc()), p)
    return Page(items=[_call_out(c, perms, lang) for c in rows], total=total,
                page=p.page, size=p.size)


@app.get("/api/members/{member_id}/trend", response_model=list[CallOut])
def member_trend(member_id: str, days: int = Query(30, ge=1, le=90),
                 user: User = Depends(current_user), db: Session = Depends(get_db),
                 lang: Lang = Depends(request_lang)):
    """The last few weeks of calls for the mood chart (bounded by days, so never huge)."""
    member, _, perms = member_access(db, user, member_id)
    since = datetime.now(UTC) - timedelta(days=days)
    calls = db.scalars(
        select(Call).where(Call.member_id == member.id, Call.started_at >= since)
        .order_by(Call.started_at.desc())
    )
    return [_call_out(c, perms, lang) for c in calls]


@app.get("/api/members/{member_id}/summary", response_model=summary.RangeSummary)
def member_summary(member_id: str, start: date | None = None, end: date | None = None,
                   user: User = Depends(current_user), db: Session = Depends(get_db),
                   lang: Lang = Depends(request_lang)):
    """Calls between two days (India time, both included; no start = since the first call):
    the mood chart, the numbers and a written summary."""
    member, _, perms = member_access(db, user, member_id)
    end = end or datetime.now(IST).date()
    if start and start > end:
        raise HTTPException(422, "start must be on or before end")
    stmt = select(Call).where(
        Call.member_id == member.id,
        Call.started_at < datetime.combine(end + timedelta(days=1), time(), IST),
    )
    if start:
        stmt = stmt.where(Call.started_at >= datetime.combine(start, time(), IST))
    calls = list(db.scalars(stmt.order_by(Call.started_at, Call.id)))
    seen = summary.Seen(status=perms.see_status, scores=perms.see_scores,
                        summaries=perms.see_summaries, transcripts=perms.see_transcripts)
    return summary.summarise(localize(member.name, lang), calls, start, end, seen, lang,
                             localize(member.preferred_name or member.name, lang))


@app.get("/api/calls", response_model=Page[CallOut])
def my_calls(q: str | None = None, status: str | None = None, direction: str | None = None,
             p: PageParams = Depends(page_params), user: User = Depends(current_user),
             db: Session = Depends(get_db), lang: Lang = Depends(request_lang)):
    """The call log: every call this person can see, newest first, like a phone's Calls
    tab. Members see their own; Care Leads and caretakers, the people they look after.
    Search matches the member's name, or the summary where they may read it."""
    scope = {m.id: (m, permissions(level)) for m, level in _visible_members(db, user)}
    if not scope:
        return Page(items=[], total=0, page=p.page, size=p.size)
    stmt = select(Call).where(Call.member_id.in_(scope))
    if statuses := split(status):
        stmt = stmt.where(Call.status.in_(statuses),
                          Call.member_id.in_([i for i, (_, pm) in scope.items() if pm.see_status]))
    if directions := split(direction):
        stmt = stmt.where(Call.direction.in_(directions))
    if q and q.strip():
        named = [i for i, (m, _) in scope.items()
                 if matches(q, *(localize(m.name, x) for x in ("en", "hi")))]
        readable = [i for i, (_, pm) in scope.items() if pm.see_summaries]
        like = f"%{q.strip()}%"
        stmt = stmt.where(or_(Call.member_id.in_(named), (Call.member_id.in_(readable)) & or_(
            Call.summary.ilike(like), Call.summary_hi.ilike(like))))
    rows, total = sql_page(db, stmt.order_by(Call.started_at.desc(), Call.id.desc()), p)
    items = [_call_out(c, scope[c.member_id][1], lang, scope[c.member_id][0]) for c in rows]
    return Page(items=items, total=total, page=p.page, size=p.size)


@app.get("/api/calls/{call_id}", response_model=CallOut)
def get_call(call_id: int, user: User = Depends(current_user), db: Session = Depends(get_db),
             lang: Lang = Depends(request_lang)):
    call = db.get(Call, call_id)
    if not call:
        raise HTTPException(404, "Call not found")
    _, _, perms = member_access(db, user, call.member_id)
    return _call_out(call, perms, lang)


def _alert_scope(db: Session, user: User) -> dict[str, tuple[Member, Permissions]]:
    """Members whose alerts this person may see."""
    scope = {}
    for member, level in _visible_members(db, user):
        perms = permissions(level)
        if perms.see_alerts:
            scope[member.id] = (member, perms)
    return scope


@app.get("/api/alerts", response_model=Page[AlertOut])
def list_alerts(q: str | None = None, level: str | None = None, state: str | None = None,
                member_id: str | None = None, p: PageParams = Depends(page_params),
                user: User = Depends(current_user), db: Session = Depends(get_db),
                lang: Lang = Depends(request_lang)):
    """New first, then newest. Search by member; filter by level, new/seen, one member."""
    scope = _alert_scope(db, user)
    ids = [mid for mid, (m, _) in scope.items()
           if (not member_id or mid == member_id) and matches(q, *_member_texts(m))]
    stmt = select(Alert).where(Alert.member_id.in_(ids))
    if levels := split(level):
        stmt = stmt.where(Alert.level.in_(levels))
    if state == "new":
        stmt = stmt.where(Alert.acknowledged_at.is_(None))
    elif state == "seen":
        stmt = stmt.where(Alert.acknowledged_at.is_not(None))
    seen_last = case((Alert.acknowledged_at.is_(None), 0), else_=1)
    rows, total = sql_page(
        db, stmt.order_by(seen_last, Alert.created_at.desc(), Alert.id.desc()), p)
    items = []
    for a in rows:
        member, perms = scope[a.member_id]
        items.append(AlertOut(
            id=a.id, member_id=member.id, member_name=member.name, level=a.level,
            message=alert_rules.reasons_text(a.reason, lang) if perms.see_alert_reason
            else alert_rules.family_message(localize(member.preferred_name, lang),
                                            a.level, lang),
            created_at=a.created_at, acknowledged=a.acknowledged_at is not None,
        ))
    return Page(items=items, total=total, page=p.page, size=p.size)


class AlertCount(BaseModel):
    new: int


@app.get("/api/alerts/count", response_model=AlertCount)
def count_alerts(user: User = Depends(current_user), db: Session = Depends(get_db)):
    """New (unseen) alerts, for the badge in the navigation."""
    ids = list(_alert_scope(db, user))
    n = db.scalar(select(func.count()).select_from(Alert)
                  .where(Alert.member_id.in_(ids), Alert.acknowledged_at.is_(None))) or 0
    return AlertCount(new=n)


@app.post("/api/alerts/{alert_id}/ack", status_code=204)
def ack_alert(alert_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    alert = db.get(Alert, alert_id)
    if not alert:
        raise HTTPException(404, "Alert not found")
    _, _, perms = member_access(db, user, alert.member_id)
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
    member, _, perms = member_access(db, user, member_id)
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


# --- the Care Circle: who looks after this member ----------------------------------------
# The Care Lead (doctor) and the lead caretakers ("primary"; there can be several) manage it.
# A lead caretaker can step down or leave only while another lead caretaker remains.

CIRCLE_LEVELS = ("alerts", "updates", "primary")


class CircleIn(BaseModel):
    name: str
    relation: str
    access_level: str = "alerts"


class CirclePatch(BaseModel):
    relation: str | None = None
    access_level: str | None = None


def _circle_manager(db: Session, user: User, member_id: str) -> Member:
    member, _, perms = member_access(db, user, member_id)
    if not perms.manage_circle:
        raise HTTPException(403, "Only the Care Lead or the lead caretaker can change the circle")
    return member


def _set_level(link: CircleLink, level: str) -> None:
    if level not in CIRCLE_LEVELS:
        raise HTTPException(422, "Unknown access level")
    link.access_level = level


def _check_not_last_lead(member: Member, link: CircleLink, user: User) -> None:
    """A lead caretaker can't drop their own lead role if nobody else would hold it."""
    others = [c for c in member.circle if c is not link and c.access_level == "primary"]
    if link.user_id == user.id and link.access_level == "primary" and not others:
        raise HTTPException(409, "Make someone else a lead caretaker first")


def _circle_out(member: Member) -> list[CircleOut]:
    return [CircleOut(user_id=c.user_id, name=c.user.name, relation=c.relation,
                      access_level=c.access_level) for c in member.circle]


@app.get("/api/members/{member_id}/circle", response_model=Page[CircleOut])
def list_circle(member_id: str, q: str | None = None, p: PageParams = Depends(page_params),
                user: User = Depends(current_user), db: Session = Depends(get_db),
                lang: Lang = Depends(request_lang)):
    """The circle as a list: lead caretaker first, search by name or relation, paged."""
    member, level, _ = member_access(db, user, member_id)
    if level not in (Level.FULL, Level.PRIMARY, Level.SELF):
        raise HTTPException(403, "You can't see this circle")
    people = sorted(_circle_out(member), key=lambda c: (c.access_level != "primary", c.name))
    people = [c for c in people
              if matches(q, c.name, c.relation, localize(c.name, lang), localize(c.relation, lang))]
    items, total = list_page(people, p)
    return Page(items=items, total=total, page=p.page, size=p.size)


@app.post("/api/members/{member_id}/circle", response_model=list[CircleOut], status_code=201)
def add_to_circle(member_id: str, body: CircleIn, user: User = Depends(current_user),
                  db: Session = Depends(get_db)):
    """Add a caretaker. They get a Care Circle account (an invite would go out here)."""
    member = _circle_manager(db, user, member_id)
    name, relation = body.name.strip(), body.relation.strip()
    if not name or not relation:
        raise HTTPException(422, "Add a name and how they are related")
    lead = db.get(User, member.care_lead_id)
    person = User(id=f"cc-{uuid4().hex[:10]}", name=name[:120], role="care_circle",
                  org_id=lead.org_id if lead else user.org_id)
    db.add(person)
    link = CircleLink(member_id=member.id, user_id=person.id, relation=relation[:60],
                      access_level="alerts")
    member.circle.append(link)
    _set_level(link, body.access_level)
    db.commit()
    db.refresh(member)
    return _circle_out(member)


@app.patch("/api/members/{member_id}/circle/{user_id}", response_model=list[CircleOut])
def change_circle(member_id: str, user_id: str, body: CirclePatch,
                  user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Change how they are related, what they may see, or make them a lead caretaker."""
    member = _circle_manager(db, user, member_id)
    link = next((c for c in member.circle if c.user_id == user_id), None)
    if not link:
        raise HTTPException(404, "Not in this circle")
    if body.relation is not None and body.relation.strip():
        link.relation = body.relation.strip()[:60]
    if body.access_level is not None:
        if body.access_level != "primary":
            _check_not_last_lead(member, link, user)
        _set_level(link, body.access_level)
    db.commit()
    db.refresh(member)
    return _circle_out(member)


@app.delete("/api/members/{member_id}/circle/{user_id}", response_model=list[CircleOut])
def remove_from_circle(member_id: str, user_id: str, user: User = Depends(current_user),
                       db: Session = Depends(get_db)):
    member = _circle_manager(db, user, member_id)
    link = next((c for c in member.circle if c.user_id == user_id), None)
    if not link:
        raise HTTPException(404, "Not in this circle")
    _check_not_last_lead(member, link, user)
    member.circle.remove(link)
    db.delete(link)
    db.flush()
    # Someone added here who now looks after nobody has no reason to keep an account.
    person = db.get(User, user_id)
    if person and person.role == "care_circle" and not db.scalar(
            select(func.count()).select_from(CircleLink).where(CircleLink.user_id == user_id)):
        db.delete(person)
    db.commit()
    db.refresh(member)
    return _circle_out(member)


@app.get("/api/members/{member_id}/observations", response_model=Page[ObservationOut])
def list_observations(member_id: str, q: str | None = None,
                      p: PageParams = Depends(page_params), user: User = Depends(current_user),
                      db: Session = Depends(get_db)):
    member, level, _ = member_access(db, user, member_id)
    stmt = select(Observation).where(Observation.member_id == member.id)
    if level not in (Level.FULL, Level.PRIMARY):
        stmt = stmt.where(Observation.author_id == user.id)  # only your own notes
    if q and q.strip():
        stmt = stmt.where(Observation.text.ilike(f"%{q.strip()}%"))
    rows, total = sql_page(
        db, stmt.order_by(Observation.created_at.desc(), Observation.id.desc()), p)
    authors = {u.id: u.name for u in db.scalars(
        select(User).where(User.id.in_({o.author_id for o in rows})))}
    return Page(items=[ObservationOut(id=o.id, author_name=authors.get(o.author_id, ""),
                                      text=o.text, created_at=o.created_at) for o in rows],
                total=total, page=p.page, size=p.size)


@app.post("/api/members/{member_id}/observations", response_model=ObservationOut,
          status_code=201)
def add_observation(member_id: str, body: ObservationIn, user: User = Depends(current_user),
                    db: Session = Depends(get_db)):
    member, _, perms = member_access(db, user, member_id)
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
