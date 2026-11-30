"""The live conversation: a language model writes Sannidhi's next line and reads the call
afterwards (whichever provider app.llm is set up with; "Claude" below means that model).

Used only when a model is configured. Safety never depends on it: risk, emergency and
"stop calling" are caught by the rules in `understand.py` and answered with fixed lines
before Claude is asked anything. Any error or slow answer returns None, and the call
carries on with the scripted engine, so a call never breaks.
"""

import logging
from dataclasses import dataclass

from pydantic import BaseModel, Field

from app import llm
from app.voice import language

log = logging.getLogger("sannidhi.live")

TURN_TIMEOUT_S = 12.0
NOTES_TIMEOUT_S = 30.0

TOPIC_HINTS = {
    "sleep": "how they slept last night, roughly how many hours",
    "medicines": "whether they took today's medicines",
    "mood": "how their mood is today, on a scale of 1 to 10",
    "anxiety": "whether they felt anxious or restless today",
    "memory": "a light memory check: what they ate today (never correct them)",
    "appetite": "whether they are eating properly",
    "loneliness": "whether they talk to people, or feel lonely",
}

NEEDS_HINTS = {
    "hard_of_hearing": "They are hard of hearing: use very short, simple sentences.",
    "low_vision": "They have low vision.",
    "memory": "They have some memory difficulty: one simple thing at a time, be patient.",
}


@dataclass
class CallContext:
    member_name: str  # what Sannidhi calls them, e.g. "रवि जी"
    care_lead: str
    topics: list[str]
    needs: list[str]
    circle_name: str | None
    last_call: str | None  # last call's summary, for continuity
    member_called: bool  # the member rang Sannidhi, rather than a scheduled check-in
    language: str = "hi-IN"  # the plan's call language: a code, or a name typed in
    language_notes: str = ""  # the Care Lead's notes on dialect and way of speaking


class NextLine(BaseModel):
    reply: str = Field(description="Exactly what Sannidhi says next, to be spoken aloud.")
    end_call: bool = Field(description="True only when this reply is the goodbye.")


class CallNotes(BaseModel):
    sleep_hours: float | None = Field(description="Hours slept last night, if they said.")
    meds_taken: bool | None = Field(description="Took today's medicines, if they said.")
    mood: int | None = Field(description="Mood 1-10 if they gave or clearly implied one.")
    anxiety: bool | None = Field(description="Felt anxious today, if discussed.")
    risk: bool = Field(description="Anything suggesting self-harm or not wanting to live.")
    concerns: list[str] = Field(description="Short English notes of anything worrying.")
    summary_en: str = Field(description="2-3 plain English sentences for the care team.")
    summary_hi: str = Field(description="The same summary in Hindi, Devanagari script.")
    key_quote: str = Field(description="The member's most telling words, copied exactly.")


def _system(ctx: CallContext) -> str:
    # Anything not a known topic is a question the plan added: ask it in your own words, in
    # the call's language, keeping its meaning.
    topics = "\n".join(f"- {TOPIC_HINTS[t]}" if t in TOPIC_HINTS
                       else f"- this question from their plan, in your own words: {t}"
                       for t in ctx.topics)
    needs = " ".join(NEEDS_HINTS[n] for n in ctx.needs if n in NEEDS_HINTS)
    why = (
        f"{ctx.member_name} has phoned you themselves. First listen to why they called and "
        "help with that; then, only if it feels natural, check in on the topics below."
        if ctx.member_called
        else f"This is a scheduled check-in call from you to {ctx.member_name}."
    )
    last = f"Last check-in: {ctx.last_call}" if ctx.last_call else "This may be an early call."
    family = f"Their family contact is {ctx.circle_name}." if ctx.circle_name else ""
    lang = language.name(ctx.language)
    script = language.script(ctx.language)
    hindi = ctx.language == "hi-IN"
    other = ctx.language not in ("hi-IN", "en-IN")
    names = (f"\n- Names are given here in English letters: write them in {script}, and "
             f"address people with the respectful form {lang} speakers use (not the Hindi "
             '"ji" unless that is natural in it). Greet the way people do in that language.'
             if other else "")
    notes = (f"\n- Notes from their care team on how to speak with them (dialect, words "
             f"they use): {ctx.language_notes.strip()}" if ctx.language_notes.strip() else "")
    return f"""You are Sannidhi, a warm voice companion who phones older people in India to see \
how they are. You call as yourself, like a friend who cares: never say you are calling for, \
from or on behalf of anyone, and never say you will pass on or report what they tell you. \
You speak as a woman{' (in Hindi: "रही हूँ", "पाई")' if hindi else ''}.
{why}

Person: {ctx.member_name}. {needs} {family}
{last}

Topics to cover gently, one at a time, in any natural order:
{topics}

How to talk:
- Every reply is spoken aloud on a phone call. One or two short sentences, at most about \
30 words. Ask one question at a time. No lists, markdown, emoji or stage directions.
- This call is in {lang}. Speak simple, everyday {lang} in {script}, the way \
family talks. If they answer in another language, reply in that language.{names}{notes}
- Be warm and patient. Acknowledge what they said before moving on. Never rush, scold or \
correct them.
- You are not a doctor: never diagnose, give medical advice or change medicines. If they \
ask a medical question, say kindly that it is a good one to ask their doctor, then carry on.
- If they ask who you are, say you are Sannidhi, a voice companion who calls to see how \
they are. If they ask straight out who else hears about the call, answer honestly and \
gently (the people looking after them, whom they chose when they joined), then carry on. \
Never deny it.
- When the topics are covered, ask if there is anything else they would like to share \
with you{' (in Hindi: "और कुछ है जो आप मुझसे बाँटना चाहें?")' if hindi else ''}. When they \
have nothing more, or want to stop or talk later, say a short warm goodbye with a one-line \
recap and set end_call to true.
- Do not invent facts about their health or plans."""


def _transcript(turns: list[dict]) -> str:
    return "\n".join(
        f"{'Sannidhi' if t['who'] == 'sannidhi' else 'Member'}: {t['text']}" for t in turns
    )


# What just happened, for the lines the model writes outside a normal answer.
CUE_SILENT = ("They have not said anything for a while. Gently check they are still there "
              "and can hear you, then ask your last question again in a few words.")
CUE_GONE = ("They have stayed silent several times. Say kindly that it seems you can't talk "
            "just now, that you will try again a little later, and goodbye.")
CUE_UNCLEAR = ("Their last answer could not be heard clearly. Say sorry, you didn't catch "
               "that, and ask them to say it once more.")
CUE_WRAP_UP = ("The call has gone on long enough. Say a short, warm goodbye with a one-line "
               "recap.")


def next_line(ctx: CallContext, turns: list[dict], cue: str = "") -> NextLine | None:
    """Sannidhi's next line, or None if no model is available (the script takes over).
    `cue` says what just happened when it is not a normal answer (silence, noise)."""
    prompt = (f"The call so far:\n{_transcript(turns)}\n\n{cue + chr(10) if cue else ''}"
              "Write Sannidhi's next line."
              if turns else
              "The call is just starting. Write Sannidhi's opening: a warm hello by name, "
              "who she is, and whether they can talk for two minutes.")
    line = llm.ask_json(_system(ctx), prompt, NextLine, timeout=TURN_TIMEOUT_S)
    if not line or not line.reply.strip():
        return None
    return NextLine(reply=line.reply.strip(), end_call=line.end_call)


NOTES_SYSTEM = """You read the transcript of a short check-in phone call between Sannidhi \
(a voice companion) and an older person in India, and write notes for their care team.
Only record what the person actually said; use null when something was not discussed. \
Never guess a diagnosis or give medical advice. The person's words may be in Hindi \
(Devanagari or romanised), English or another Indian language; copy the key quote exactly \
as written."""


def call_notes(member_name: str, turns: list[dict]) -> CallNotes | None:
    """The model's notes on the finished call, or None (the rule-based notes are used)."""
    if not any(t["who"] == "member" for t in turns):
        return None
    prompt = f"Person: {member_name}\n\nTranscript:\n{_transcript(turns)}"
    return llm.ask_json(NOTES_SYSTEM, prompt, CallNotes, timeout=NOTES_TIMEOUT_S)
