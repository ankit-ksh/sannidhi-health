"""Alert rules: compare recent calls with the member's own baseline.

Pure functions over simple values so they can be unit-tested without a database.
"""

from dataclasses import dataclass
from statistics import median

from app.i18n import Lang


@dataclass(frozen=True)
class CallFacts:
    mood: int | None
    meds_taken: bool | None
    risk: bool
    speech_rate: float | None
    answered: bool = True


@dataclass(frozen=True)
class Reason:
    """Why a member's status changed, as a code (plus a number) rendered per language."""

    code: str  # risk | unanswered | mood_low | meds_missed | speech_slower
    value: float | None = None

    def text(self, lang: Lang) -> str:
        template = REASON_TEXT[lang].get(self.code, self.code)
        return template.format(value=f"{self.value:g}" if self.value is not None else "")


REASON_TEXT: dict[Lang, dict[str, str]] = {
    "en": {
        "risk": "Risk statement in the latest call",
        "unanswered": "Last two calls went unanswered",
        "mood_low": "Mood below their usual ({value}) across two calls",
        "meds_missed": "Medicines missed in two of the last three calls",
        "speech_slower": "Speaking noticeably slower than their usual",
    },
    "hi": {
        "risk": "पिछली कॉल में जोखिम वाली बात कही",
        "unanswered": "पिछली दो कॉल का जवाब नहीं मिला",
        "mood_low": "दो कॉल से मूड सामान्य ({value}) से कम",
        "meds_missed": "पिछली तीन में से दो कॉल में दवाई छूटी",
        "speech_slower": "सामान्य से काफ़ी धीमे बोल रहे हैं",
    },
}


def encode_reasons(reasons: tuple[Reason, ...]) -> str:
    """Stored form, e.g. "mood_low=7;meds_missed"."""
    return ";".join(r.code if r.value is None else f"{r.code}={r.value:g}" for r in reasons)


def reasons_text(stored: str, lang: Lang) -> str:
    """Render stored reasons in the viewer's language (older free text passes through)."""
    out = []
    for part in filter(None, (p.strip() for p in stored.split(";"))):
        code, _, value = part.partition("=")
        if code not in REASON_TEXT["en"]:
            out.append(part)
            continue
        out.append(Reason(code, float(value) if value else None).text(lang))
    return "; ".join(out)


@dataclass(frozen=True)
class Verdict:
    status: str  # green | amber | red
    reasons: tuple[Reason, ...]

    def reason_texts(self, lang: Lang) -> list[str]:
        return [r.text(lang) for r in self.reasons]


BASELINE_MIN_CALLS = 3
RECENT_WINDOW = 2
MOOD_DROP = 2  # points below own median
SPEECH_DROP = 0.15  # 15% slower than own median


def _median(values: list[float]) -> float | None:
    return median(values) if values else None


def evaluate(calls_newest_first: list[CallFacts]) -> Verdict:
    """Decide green/amber/red from the newest calls versus the older ones (the baseline)."""
    if not calls_newest_first:
        return Verdict("green", ())

    latest = calls_newest_first[0]
    if latest.risk:
        return Verdict("red", (Reason("risk"),))

    recent = calls_newest_first[:RECENT_WINDOW]
    history = calls_newest_first[RECENT_WINDOW:]
    reasons: list[Reason] = []

    if len(recent) == RECENT_WINDOW and not any(c.answered for c in recent):
        reasons.append(Reason("unanswered"))

    base_mood = _median([c.mood for c in history if c.mood is not None])
    if (
        base_mood is not None
        and len(history) >= BASELINE_MIN_CALLS
        and len(recent) == RECENT_WINDOW
        and all(c.mood is not None and c.mood <= base_mood - MOOD_DROP for c in recent)
    ):
        reasons.append(Reason("mood_low", base_mood))

    last3 = [c.meds_taken for c in calls_newest_first[:3] if c.meds_taken is not None]
    if last3.count(False) >= 2:
        reasons.append(Reason("meds_missed"))

    base_rate = _median([c.speech_rate for c in history if c.speech_rate is not None])
    if (
        base_rate is not None
        and len(history) >= BASELINE_MIN_CALLS
        and all(
            c.speech_rate is not None and c.speech_rate <= base_rate * (1 - SPEECH_DROP)
            for c in recent
        )
        and len(recent) == RECENT_WINDOW
    ):
        reasons.append(Reason("speech_slower"))

    return Verdict("amber" if reasons else "green", tuple(reasons))


FAMILY_TEXT: dict[Lang, dict[str, str]] = {
    "en": {
        "red": "{name} needs support today. Please call them now.",
        "amber": "{name} has had a harder few days. A call from you would help.",
        "green": "{name} is doing okay.",
    },
    "hi": {
        "red": "{name} को आज सहारे की ज़रूरत है। कृपया अभी उन्हें फ़ोन करें।",
        "amber": "{name} के पिछले कुछ दिन मुश्किल रहे हैं। आपका एक फ़ोन मदद करेगा।",
        "green": "{name} ठीक हैं।",
    },
}


def family_message(preferred_name: str, status: str, lang: Lang = "en") -> str:
    """Wording for the Care Circle: no quotes or clinical detail."""
    texts = FAMILY_TEXT[lang]
    return texts.get(status, texts["green"]).format(name=preferred_name)
