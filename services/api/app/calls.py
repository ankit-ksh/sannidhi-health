"""Live check-in calls: start, take turns, finish (analyse, score, alert).

Round 2 runs the call in the browser (speech recognition + voice) and the conversation here.
Sessions live in memory: fine for one API process; move to Redis with the worker later.
"""

import json
import logging
import time
import uuid
from dataclasses import dataclass, field
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import alerts as alert_rules
from app.access import Level
from app.auth import current_user, member_access
from app.db import get_db
from app.i18n import Lang, localize, request_lang
from app.models import Alert, Call, Member, User
from app.voice.analysis import speech_markers
from app.voice.script import Line, ScriptedCall

log = logging.getLogger("sannidhi.calls")
router = APIRouter(prefix="/api/calls", tags=["calls"])

SESSION_TTL_S = 60 * 60
MAX_SEGMENT_BYTES = 5 * 1024 * 1024


@dataclass
class CallSession:
    id: str
    member_id: str
    started_by: str
    engine: ScriptedCall
    started_at: datetime
    turns: list[dict] = field(default_factory=list)
    created: float = field(default_factory=time.monotonic)


_sessions: dict[str, CallSession] = {}


class LineOut(BaseModel):
    text: str


class TurnOut(BaseModel):
    reply: LineOut
    done: bool
    step: str


class StartOut(TurnOut):
    call_id: str
    member_name: str
    slow_voice: bool


class StartIn(BaseModel):
    member_id: str


class TurnIn(BaseModel):
    text: str | None = None
    event: str | None = None  # "silence"


class FinishOut(BaseModel):
    call_id: int | None  # None: nothing was saved (the member never answered)
    status: str | None
    summary: str
    reasons: list[str]


# A call where the member said nothing tells us nothing about how they are, so it is not
# saved and does not move their status.
NOT_SAVED: dict[Lang, str] = {
    "en": "No answers this time, so nothing was saved.",
    "hi": "इस बार कोई जवाब नहीं मिला, इसलिए कुछ सेव नहीं हुआ।",
}


def _gc() -> None:
    now = time.monotonic()
    for sid in [s for s, v in _sessions.items() if now - v.created > SESSION_TTL_S]:
        _sessions.pop(sid, None)


def _session(call_id: str, user: User) -> CallSession:
    s = _sessions.get(call_id)
    if not s or s.started_by != user.id:
        raise HTTPException(404, "Call not found or already finished")
    return s


def _say(s: CallSession, line: Line) -> LineOut:
    s.turns.append({"who": "sannidhi", "text": line.text})
    return LineOut(text=line.text)


@router.post("/start", response_model=StartOut)
def start_call(body: StartIn, user: User = Depends(current_user),
               db: Session = Depends(get_db)):
    member, level, _ = member_access(db, user, body.member_id)
    if level not in (Level.SELF, Level.FULL):
        raise HTTPException(403, "Only the member, or their Care Lead for a demo, can start a call")
    _gc()
    lead = db.get(User, member.care_lead_id)
    # The call speaks Hindi, so names go into it in Devanagari.
    circle = next((localize(c.user.name, "hi").split()[0] for c in member.circle
                   if c.access_level in ("primary", "alerts")), None)
    topics = member.plan.topics if member.plan else ["sleep", "medicines", "mood"]
    engine = ScriptedCall(localize(member.preferred_name, "hi"),
                          localize(lead.name, "hi") if lead else "आपके डॉक्टर",
                          topics, member.needs, circle)
    s = CallSession(id=uuid.uuid4().hex, member_id=member.id, started_by=user.id,
                    engine=engine, started_at=datetime.now(UTC))
    _sessions[s.id] = s
    log.info("call %s started for %s", s.id, member.id)
    return StartOut(call_id=s.id, member_name=localize(member.preferred_name),
                    slow_voice="hard_of_hearing" in member.needs,
                    reply=_say(s, engine.opening()), done=False, step=engine.step)


@router.post("/{call_id}/turn", response_model=TurnOut)
def take_turn(call_id: str, body: TurnIn, user: User = Depends(current_user)):
    s = _session(call_id, user)
    if s.engine.done:
        raise HTTPException(409, "The call has ended")
    if body.event == "silence":
        line = s.engine.silence()
    elif body.text and body.text.strip():
        s.turns.append({"who": "member", "text": body.text.strip()})
        line = s.engine.reply(body.text.strip())
    else:
        raise HTTPException(422, "Send what the member said, or event=silence")
    return TurnOut(reply=_say(s, line), done=s.engine.done, step=s.engine.step)


SUMMARY_TEXT: dict[Lang, dict[str, str]] = {
    "en": {
        "sleep": "Slept about {v} hours", "meds_yes": "took medicines",
        "meds_no": "missed medicines", "mood": "mood {v}/10", "anxiety": "felt anxious today",
        "short": "Short call.",
        "risk": "Said something that may indicate risk: needs a human check today.",
        "emergency": "Mentioned a possible physical emergency.",
        "later": "Asked to talk later.", "stop": "Asked to stop calls.", "unclear": "Unclear: {v}.",
    },
    "hi": {
        "sleep": "करीब {v} घंटे सोए", "meds_yes": "दवाई ली", "meds_no": "दवाई छूटी",
        "mood": "मूड {v}/10", "anxiety": "आज घबराहट हुई", "short": "छोटी कॉल।",
        "risk": "ऐसी बात कही जो जोखिम दिखा सकती है: आज किसी इंसान को बात करनी चाहिए।",
        "emergency": "किसी शारीरिक आपात स्थिति का ज़िक्र किया।",
        "later": "बाद में बात करने को कहा।", "stop": "कॉल बंद करने को कहा।",
        "unclear": "साफ़ नहीं समझ आया: {v}।",
    },
}
TOPIC_TEXT: dict[Lang, dict[str, str]] = {
    "en": {"sleep": "sleep", "medicines": "medicines", "mood": "mood", "anxiety": "anxiety",
           "memory": "memory", "appetite": "appetite", "loneliness": "loneliness"},
    "hi": {"sleep": "नींद", "medicines": "दवाई", "mood": "मूड", "anxiety": "घबराहट",
           "memory": "याददाश्त", "appetite": "भूख", "loneliness": "अकेलापन"},
}


def _summary(f, lang: Lang) -> str:
    t = SUMMARY_TEXT[lang]
    parts = []
    if f.sleep_hours is not None:
        parts.append(t["sleep"].format(v=f"{f.sleep_hours:g}"))
    if f.meds_taken is not None:
        parts.append(t["meds_yes"] if f.meds_taken else t["meds_no"])
    if f.mood is not None:
        parts.append(t["mood"].format(v=f.mood))
    if f.anxiety:
        parts.append(t["anxiety"])
    end = "।" if lang == "hi" else "."
    joined = ", ".join(parts)
    text = (joined[:1].upper() + joined[1:] + end) if parts else t["short"]
    extras = [t[k] for k, on in (("risk", f.risk), ("emergency", f.emergency),
                                 ("later", f.rescheduled), ("stop", f.stop_requested)) if on]
    if f.unclear:
        extras.append(t["unclear"].format(v=", ".join(TOPIC_TEXT[lang].get(x, x)
                                                       for x in f.unclear)))
    return " ".join([text, *extras])


@router.post("/{call_id}/finish", response_model=FinishOut)
async def finish_call(call_id: str, duration_s: int = Form(0), channel: str = Form("app"),
                      segments: list[UploadFile] = File(default=[]),
                      user: User = Depends(current_user), db: Session = Depends(get_db),
                      lang: Lang = Depends(request_lang)):
    s = _session(call_id, user)
    _sessions.pop(call_id, None)
    f = s.engine.facts

    audio = []
    for seg in segments[:60]:
        data = await seg.read(MAX_SEGMENT_BYTES + 1)
        if len(data) <= MAX_SEGMENT_BYTES:
            audio.append(data)
    markers = speech_markers(audio) if audio else None

    member_lines = [t["text"] for t in s.turns if t["who"] == "member"]
    if not member_lines:
        log.info("call %s for %s ended with no answers; not saved", s.id, s.member_id)
        return FinishOut(call_id=None, status=None, summary=NOT_SAVED[lang], reasons=[])
    # What they chose to share matters most; otherwise their fullest answer.
    shared = f.open_share if len(f.open_share.split()) >= 3 else ""
    quote = shared or max(member_lines, key=lambda t: len(t.split()), default="")

    call = Call(
        member_id=s.member_id, started_at=s.started_at, duration_s=max(duration_s, 1),
        channel=channel if channel in ("app", "phone") else "app", mode="demo",
        transcript=s.turns, summary=_summary(f, "en"), summary_hi=_summary(f, "hi"),
        key_quote=quote, mood=f.mood,
        sleep_hours=f.sleep_hours, meds_taken=f.meds_taken, risk=f.risk or f.emergency,
        speech_rate=markers.speech_rate if markers else None,
        pause_ratio=markers.pause_ratio if markers else None,
    )
    db.add(call)
    db.flush()

    history = list(db.scalars(select(Call).where(Call.member_id == s.member_id)
                              .order_by(Call.started_at.desc()).limit(12)))
    previous_status = history[1].status if len(history) > 1 else "green"
    verdict = alert_rules.evaluate([
        alert_rules.CallFacts(mood=c.mood, meds_taken=c.meds_taken, risk=c.risk,
                              speech_rate=c.speech_rate, answered=c.duration_s > 0)
        for c in history
    ])
    call.status = verdict.status

    member = db.get(Member, s.member_id)
    if verdict.status == "red" or (verdict.status == "amber" and previous_status == "green"):
        db.add(Alert(member_id=member.id, call_id=call.id, level=verdict.status,
                     reason=alert_rules.encode_reasons(verdict.reasons),
                     family_message=alert_rules.family_message(member.preferred_name,
                                                               verdict.status)))
    db.commit()
    log.info("call %s finished for %s: %s %s", s.id, member.id, verdict.status,
             json.dumps({"markers": markers.__dict__ if markers else None}))
    return FinishOut(call_id=call.id, status=verdict.status,
                     summary=call.summary_hi if lang == "hi" else call.summary,
                     reasons=verdict.reason_texts(lang))
