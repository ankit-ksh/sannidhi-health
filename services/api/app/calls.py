"""Check-in calls: start, take turns, finish (analyse, score, alert).

The browser does speech recognition; the conversation runs here. Sannidhi's voice is
the device's own unless one is chosen on the admin page (app.tts): then each line can be
fetched as audio from /api/calls/{id}/voice/{n}. With an
Anthropic key, Claude writes each line (app.voice.live) and reads the call afterwards;
the scripted engine runs alongside every call, answers anything safety-related itself,
and takes over if Claude is unavailable. Sessions live in memory: fine for one API process.
"""

import json
import logging
import re
import time
import uuid
from dataclasses import dataclass, field
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import alerts as alert_rules
from app import llm, stt, tts
from app.access import Level
from app.auth import current_user, member_access
from app.db import get_db
from app.i18n import Lang, localize, request_lang
from app.models import Alert, Call, Member, User
from app.voice import language, live
from app.voice import understand as u
from app.voice.analysis import speech_markers
from app.voice.script import Line, ScriptedCall

log = logging.getLogger("sannidhi.calls")
router = APIRouter(prefix="/api/calls", tags=["calls"])

SESSION_TTL_S = 60 * 60
MAX_SEGMENT_BYTES = 5 * 1024 * 1024
# A live call wraps up after this many answers, however the conversation is going.
MAX_LIVE_TURNS = 16
GOODBYE = {"hi": Line("आपसे बात करके बहुत अच्छा लगा। अपना ख्याल रखिए। नमस्ते।"),
           "en": Line("It was lovely talking to you. Take care. Namaste.")}
# The member spoke but the words could not be made out (noise, a failed transcription).
UNCLEAR = {"hi": Line("माफ़ कीजिए, ठीक से सुनाई नहीं दिया। एक बार फिर बताइए?"),
           "en": Line("Sorry, I couldn't hear that well. Could you say it once more?")}


@dataclass
class CallSession:
    id: str
    member_id: str
    started_by: str
    engine: ScriptedCall
    started_at: datetime
    ctx: live.CallContext
    lang: str = "hi-IN"  # the code Sannidhi's voice and hearing use
    spoken: str = ""  # a language the plan typed in by name ("Bhojpuri"); "" for a known one
    # Claude writes the lines while this is true; the first failure hands over to the script.
    live: bool = False
    done: bool = False
    slow: bool = False  # the member is hard of hearing: a slower voice
    turns: list[dict] = field(default_factory=list)
    # Sannidhi's lines in order, and the audio made for them so far.
    said: list[str] = field(default_factory=list)
    audio: dict[int, tts.Audio] = field(default_factory=dict)
    created: float = field(default_factory=time.monotonic)


_sessions: dict[str, CallSession] = {}


class LineOut(BaseModel):
    text: str
    # This line as audio at /api/calls/{call_id}/voice/{voice}; None = the device's voice.
    voice: int | None = None


class TurnOut(BaseModel):
    reply: LineOut
    done: bool
    step: str


class StartOut(TurnOut):
    call_id: str
    language: str = "hi-IN"  # for the device's own voice and recogniser
    member_name: str
    slow_voice: bool
    # The server can turn recorded answers into text (POST /{call_id}/hear); otherwise the
    # app uses the device's own recogniser.
    hears: bool = False


class HeardOut(BaseModel):
    text: str  # "" when nothing was said


class StartIn(BaseModel):
    member_id: str
    # Answering a scheduled check-in: Sannidhi rang them, so she opens as the caller.
    scheduled: bool = False


class TurnIn(BaseModel):
    text: str | None = None
    event: str | None = None  # "silence" | "unclear"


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
    s.said.append(line.text)
    return LineOut(text=line.text, voice=len(s.said) - 1 if tts.choice() else None)


@router.post("/start", response_model=StartOut)
def start_call(body: StartIn, user: User = Depends(current_user),
               db: Session = Depends(get_db)):
    member, level, _ = member_access(db, user, body.member_id)
    # Only the member calls Sannidhi from the app. Nobody answers in their place: every
    # saved call feeds their record, numbers and alerts.
    if level != Level.SELF:
        raise HTTPException(403, "Only the member can call Sannidhi")
    _gc()
    lead = db.get(User, member.care_lead_id)
    # The plan's language (a code, or a language typed in by name) and its notes on dialect.
    # Names go into the call in Devanagari or English, like the fixed lines.
    chosen = member.plan.language if member.plan else member.language
    notes = member.plan.language_notes if member.plan else ""
    lang = language.code(chosen)
    fixed = language.fixed(chosen)
    circle = next((localize(c.user.name, fixed).split()[0] for c in member.circle
                   if c.access_level in ("primary", "alerts")), None)
    topics = member.plan.topics if member.plan else ["sleep", "medicines", "mood"]
    name = localize(member.preferred_name, fixed)
    lead_name = (localize(lead.name, fixed) if lead
                 else ("आपके डॉक्टर" if fixed == "hi" else "your doctor"))
    engine = ScriptedCall(name, lead_name, topics, member.needs, circle, lang=fixed)
    member_called = not body.scheduled  # the member rang Sannidhi themselves
    last = db.scalars(select(Call).where(Call.member_id == member.id)
                      .order_by(Call.started_at.desc()).limit(1)).first()
    if chosen in ("hi-IN", "en-IN"):
        ai_name, ai_lead, ai_circle = name, lead_name, circle
    else:
        ai_name = _plain(localize(member.preferred_name, "en"))
        ai_lead = localize(lead.name, "en") if lead else "their doctor"
        ai_circle = next((localize(c.user.name, "en").split()[0] for c in member.circle
                          if c.access_level in ("primary", "alerts")), None)
    ctx = live.CallContext(member_name=ai_name, care_lead=ai_lead, topics=topics,
                           needs=member.needs, circle_name=ai_circle,
                           last_call=last.summary if last else None,
                           member_called=member_called, language=chosen,
                           language_notes=notes)
    s = CallSession(id=uuid.uuid4().hex, member_id=member.id, started_by=user.id,
                    engine=engine, started_at=datetime.now(UTC), ctx=ctx, lang=lang,
                    spoken="" if chosen in language.NAMES else language.name(chosen),
                    live=llm.live(), slow="hard_of_hearing" in member.needs)
    _sessions[s.id] = s
    log.info("call %s started for %s (%s)", s.id, member.id, "live" if s.live else "script")
    opening = _opening(s, name, member_called)
    return StartOut(call_id=s.id, member_name=localize(member.preferred_name), language=lang,
                    slow_voice="hard_of_hearing" in member.needs,
                    hears=stt.active() is not None,
                    reply=_say(s, opening), done=False, step=engine.step)


def _plain(name: str) -> str:
    """"Kamla ji" -> "Kamla": the model adds the respectful form the call's language uses."""
    return re.sub(r"\s+ji$", "", name.strip(), flags=re.IGNORECASE)


def _ai_or(s: CallSession, cue: str, fixed: Line) -> Line:
    """In a call the model is leading, it says this moment's line in the call's language
    (and dialect); otherwise, or if it cannot, the fixed Hindi or English line."""
    if s.live:
        line = live.next_line(s.ctx, s.turns, cue)
        if line is not None:
            return Line(line.reply)
    return fixed


def _opening(s: CallSession, name: str, member_called: bool) -> Line:
    """Sannidhi's first words. Hindi and English are fixed lines; in another language, or
    with notes on dialect, the model says hello (the fixed line if it cannot)."""
    if s.live and (s.ctx.language not in ("hi-IN", "en-IN") or s.ctx.language_notes):
        first = live.next_line(s.ctx, [])
        if first is not None:
            return Line(first.reply)
    if not member_called:
        return s.engine.opening()
    if s.engine.lang == "en":
        return Line(f"Namaste {name}, this is Sannidhi. So nice of you to call. "
                    "Tell me, how are you?")
    return Line(f"नमस्ते {name}, मैं सन्निधि। आपने फ़ोन किया, बहुत अच्छा लगा। बताइए, कैसे हैं?")


@router.post("/{call_id}/turn", response_model=TurnOut)
def take_turn(call_id: str, body: TurnIn, user: User = Depends(current_user)):
    s = _session(call_id, user)
    if s.done or (not s.live and s.engine.done):
        raise HTTPException(409, "The call has ended")
    text = (body.text or "").strip()
    if body.event == "silence":
        line = s.engine.silence()  # counts the silences; the third ends the call
        s.done = s.engine.done
        line = _ai_or(s, live.CUE_GONE if s.done else live.CUE_SILENT, line)
    elif body.event == "unclear":
        # Asks again; does not count as silence.
        line = _ai_or(s, live.CUE_UNCLEAR, UNCLEAR[s.engine.lang])
    elif text:
        s.turns.append({"who": "member", "text": text})
        line, s.done = _next(s, text)
    else:
        raise HTTPException(422, "Send what the member said, or event=silence|unclear")
    return TurnOut(reply=_say(s, line), done=s.done, step=s.engine.step)


@router.post("/{call_id}/hear", response_model=HeardOut)
async def hear(call_id: str, audio: UploadFile = File(...),
               user: User = Depends(current_user)) -> HeardOut:
    """One recorded answer (WAV) as text. 502 when the provider failed: the app says it
    could not hear and listens again."""
    s = _session(call_id, user)
    wav = await audio.read(stt.MAX_BYTES + 1)
    if len(wav) > stt.MAX_BYTES:
        raise HTTPException(413, "The answer is too long")
    # The names that may come up and the last few lines help the words come out right.
    names = [n for n in (s.ctx.member_name, s.ctx.care_lead, s.ctx.circle_name,
                         "सन्निधि", "Sannidhi") if n]
    text = stt.transcribe(wav, stt.Context(call_id=s.id, names=names, turns=s.turns[-6:],
                                           lang=s.lang, spoken=s.spoken))
    if text is None:
        raise HTTPException(502, "Could not turn the answer into text")
    return HeardOut(text=text)


@router.get("/{call_id}/voice/{n}")
def line_voice(call_id: str, n: int, user: User = Depends(current_user)) -> Response:
    """Sannidhi's nth line of this call, spoken in the chosen voice. 404 when there is no
    voice (none chosen, or the provider failed): the app then uses the device's own."""
    s = _session(call_id, user)
    if not 0 <= n < len(s.said):
        raise HTTPException(404, "No such line")
    audio = s.audio.get(n) or tts.speak(s.said[n], slow=s.slow, lang=s.lang,
                                        spoken=s.spoken)
    if not audio:
        raise HTTPException(404, "No voice for this line; use the device's own")
    s.audio[n] = audio
    return Response(audio.data, media_type=audio.mime,
                    headers={"Cache-Control": "private, max-age=3600"})


def _next(s: CallSession, text: str) -> tuple[Line, bool]:
    """Sannidhi's reply to one answer, and whether the call ends with it."""
    # Safety first, always by rule: these get the fixed, reviewed lines.
    safety = (s.engine.in_risk or u.is_risk(text) or u.is_emergency(text)
              or u.wants_stop(text))
    if safety and s.engine.done:
        # The script ran out of questions while Claude talked on; reopen it so the safety
        # lines and flags still work.
        s.engine.done, s.engine.i = False, s.engine.steps.index("open_space")
    # The script hears every answer, so its notes are complete and it can take over.
    scripted = s.engine.reply(text) if not s.engine.done else GOODBYE[s.engine.lang]
    if safety or not s.live:
        return scripted, s.engine.done
    if sum(t["who"] == "member" for t in s.turns) >= MAX_LIVE_TURNS:
        return _ai_or(s, live.CUE_WRAP_UP, GOODBYE[s.engine.lang]), True
    nxt = live.next_line(s.ctx, s.turns)
    if nxt is None:
        s.live = False  # stay on the script for the rest of this call
        log.info("call %s continues on the script", s.id)
        return scripted, s.engine.done
    return Line(nxt.reply), nxt.end_call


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
    # The plan's own questions, with the member's answer in their words.
    extras += [f"{q} “{a}”" for q, a in f.custom.items()]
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
    summary, summary_hi = _summary(f, "en"), _summary(f, "hi")
    mood, sleep, meds, risk = f.mood, f.sleep_hours, f.meds_taken, f.risk or f.emergency

    # Claude's reading of the whole conversation, where available. It heard the questions
    # that were really asked, so its numbers replace the script's guesses; but it can only
    # add a risk the rules caught, never clear one.
    notes = live.call_notes(s.ctx.member_name, s.turns) if llm.live() else None
    if notes:
        summary, summary_hi = notes.summary_en or summary, notes.summary_hi or summary_hi
        mood = notes.mood if notes.mood is not None and 1 <= notes.mood <= 10 else None
        sleep = (notes.sleep_hours if notes.sleep_hours is not None
                 and 0 <= notes.sleep_hours <= 16 else None)
        meds = notes.meds_taken
        risk = risk or notes.risk
        said = " ".join(member_lines)
        if notes.key_quote and notes.key_quote.strip() in said:
            quote = notes.key_quote.strip()

    call = Call(
        member_id=s.member_id, started_at=s.started_at, duration_s=max(duration_s, 1),
        channel=channel if channel in ("app", "phone") else "app",
        mode="live" if notes else "demo",
        direction="incoming" if s.ctx.member_called else "outgoing",
        transcript=s.turns, summary=summary, summary_hi=summary_hi,
        key_quote=quote, mood=mood, sleep_hours=sleep, meds_taken=meds, risk=risk,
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
