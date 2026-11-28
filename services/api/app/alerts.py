"""Alert rules: compare recent calls with the member's own baseline.

Pure functions over simple values so they can be unit-tested without a database.
"""

from dataclasses import dataclass
from statistics import median


@dataclass(frozen=True)
class CallFacts:
    mood: int | None
    meds_taken: bool | None
    risk: bool
    speech_rate: float | None
    answered: bool = True


@dataclass(frozen=True)
class Verdict:
    status: str  # green | amber | red
    reasons: tuple[str, ...]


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
        return Verdict("red", ("Risk statement in the latest call",))

    recent = calls_newest_first[:RECENT_WINDOW]
    history = calls_newest_first[RECENT_WINDOW:]
    reasons: list[str] = []

    if len(recent) == RECENT_WINDOW and not any(c.answered for c in recent):
        reasons.append("Last two calls went unanswered")

    base_mood = _median([c.mood for c in history if c.mood is not None])
    if (
        base_mood is not None
        and len(history) >= BASELINE_MIN_CALLS
        and len(recent) == RECENT_WINDOW
        and all(c.mood is not None and c.mood <= base_mood - MOOD_DROP for c in recent)
    ):
        reasons.append(f"Mood below their usual ({base_mood:g}) across two calls")

    last3 = [c.meds_taken for c in calls_newest_first[:3] if c.meds_taken is not None]
    if last3.count(False) >= 2:
        reasons.append("Medicines missed in two of the last three calls")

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
        reasons.append("Speaking noticeably slower than their usual")

    return Verdict("amber" if reasons else "green", tuple(reasons))


def family_message(preferred_name: str, status: str) -> str:
    """Wording for the Care Circle: no quotes or clinical detail."""
    if status == "red":
        return f"{preferred_name} needs support today. Please call them now."
    if status == "amber":
        return f"{preferred_name} has had a harder few days. A call from you would help."
    return f"{preferred_name} is doing okay."
