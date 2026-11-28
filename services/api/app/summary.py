"""A member's calls over a chosen stretch of time: the mood chart, the numbers, and a short
written summary.

The numbers are always computed here. The written summary comes from Claude when a key is
set (live mode) and from a plain template otherwise, so the page works with no key at all.
"""

import logging
from dataclasses import dataclass
from datetime import date, timedelta
from statistics import mean
from zoneinfo import ZoneInfo

from pydantic import BaseModel

from app.config import get_settings
from app.i18n import Lang
from app.models import Call

log = logging.getLogger(__name__)
IST = ZoneInfo("Asia/Kolkata")
RANK = {"green": 0, "amber": 1, "red": 2}
MODEL = "claude-opus-5-5"


class Point(BaseModel):
    start: date  # first day of the bucket
    calls: int
    mood: float | None = None
    status: str | None = None  # the most serious status in the bucket


class Stats(BaseModel):
    calls: int
    mood: float | None = None
    mood_change: float | None = None  # second half minus first half
    sleep: float | None = None
    sleep_change: float | None = None
    meds_taken: int = 0
    meds_known: int = 0
    attention: int = 0  # calls that were amber or red


class RangeSummary(BaseModel):
    start: date | None
    end: date
    bucket: str  # day | week | month
    points: list[Point]
    stats: Stats
    text: str | None = None
    source: str | None = None  # ai | template
    quotes: list[str] = []


@dataclass
class Seen:
    """What this person may see (from their access level)."""

    status: bool
    scores: bool
    summaries: bool
    transcripts: bool


def local_day(call: Call) -> date:
    return call.started_at.astimezone(IST).date()


def bucket_for(start: date, end: date) -> str:
    days = (end - start).days + 1
    return "day" if days <= 31 else "week" if days <= 120 else "month"


def bucket_start(d: date, bucket: str) -> date:
    if bucket == "week":
        return d - timedelta(days=d.weekday())
    if bucket == "month":
        return d.replace(day=1)
    return d


def _avg(values: list[float]) -> float | None:
    return round(mean(values), 1) if values else None


def _change(calls: list[Call], field: str) -> float | None:
    """Second half of the stretch against the first half (needs a few calls each side)."""
    values = [getattr(c, field) for c in calls if getattr(c, field) is not None]
    if len(values) < 4:
        return None
    half = len(values) // 2
    return round(mean(values[half:]) - mean(values[:half]), 1)


def points(calls: list[Call], bucket: str, seen: Seen) -> list[Point]:
    groups: dict[date, list[Call]] = {}
    for c in calls:
        groups.setdefault(bucket_start(local_day(c), bucket), []).append(c)
    out = []
    for start in sorted(groups):
        group = groups[start]
        worst = max((c.status for c in group), key=lambda s: RANK.get(s, 0))
        out.append(Point(
            start=start, calls=len(group),
            mood=_avg([c.mood for c in group if c.mood is not None]) if seen.scores else None,
            status=worst if seen.status else None,
        ))
    return out


def stats(calls: list[Call], seen: Seen) -> Stats:
    s = Stats(calls=len(calls))
    if seen.status:
        s.attention = sum(c.status in ("amber", "red") for c in calls)
    if seen.scores:
        s.mood = _avg([c.mood for c in calls if c.mood is not None])
        s.mood_change = _change(calls, "mood")
        s.sleep = _avg([c.sleep_hours for c in calls if c.sleep_hours is not None])
        s.sleep_change = _change(calls, "sleep_hours")
        known = [c.meds_taken for c in calls if c.meds_taken is not None]
        s.meds_known, s.meds_taken = len(known), sum(known)
    return s


def quotes(calls: list[Call], limit: int = 3) -> list[str]:
    """Their own words, most recent first, without repeats."""
    out: list[str] = []
    for c in reversed(calls):
        q = (c.key_quote or "").strip()
        if q and q not in out:
            out.append(q)
        if len(out) == limit:
            break
    return out


# --- the written summary -----------------------------------------------------------------

def _trend(change: float | None, lang: Lang, unit: str = "") -> str:
    if change is None or abs(change) < 0.5:
        return "steady" if lang == "en" else "स्थिर"
    if lang == "en":
        return f"{'up' if change > 0 else 'down'} {abs(change):g}{unit} over the period"
    return f"इस दौरान {abs(change):g}{unit} {'बढ़ा' if change > 0 else 'घटा'}"


def template_text(s: Stats, lang: Lang) -> str:
    """A plain, factual summary from the numbers alone (demo mode, or if the AI fails)."""
    if not s.calls:
        return ("No calls in this period." if lang == "en" else "इस दौरान कोई कॉल नहीं हुई।")
    parts: list[str] = []
    if lang == "en":
        parts.append(f"{s.calls} call{'s' if s.calls != 1 else ''} in this period.")
        if s.mood is not None:
            parts.append(f"Mood averaged {s.mood:g} out of 10, {_trend(s.mood_change, lang)}.")
        if s.sleep is not None:
            parts.append(f"Sleep averaged {s.sleep:g} hours, "
                         f"{_trend(s.sleep_change, lang, ' h')}.")
        if s.meds_known:
            parts.append(f"Medicines were taken on {s.meds_taken} of {s.meds_known} calls.")
        if s.attention:
            parts.append(f"{s.attention} call{'s' if s.attention != 1 else ''} needed attention.")
        elif s.calls:
            parts.append("No call needed attention.")
    else:
        parts.append(f"इस दौरान {s.calls} कॉल हुईं।")
        if s.mood is not None:
            parts.append(f"मन औसतन 10 में से {s.mood:g} रहा, {_trend(s.mood_change, lang)}।")
        if s.sleep is not None:
            parts.append(f"नींद औसतन {s.sleep:g} घंटे रही, "
                         f"{_trend(s.sleep_change, lang, ' घंटे')}।")
        if s.meds_known:
            parts.append(f"{s.meds_known} में से {s.meds_taken} कॉल पर दवाई ली गई थी।")
        if s.attention:
            parts.append(f"{s.attention} कॉल पर ध्यान देने की ज़रूरत थी।")
        else:
            parts.append("किसी कॉल पर ध्यान देने की ज़रूरत नहीं थी।")
    return " ".join(parts)


SYSTEM = """You write short check-in summaries for a care team in India. You get the \
numbers for one person over a stretch of time and the notes from each phone check-in.

Write 3 to 4 plain sentences: how they have been overall, what changed and when, and \
anything the care team should look at. Use only what the notes and numbers say; do not \
guess at causes or give medical advice. No headings, lists or markdown. Calm, kind, \
factual. Refer to the person by name."""

_cache: dict[tuple, str] = {}


def ai_text(name: str, start: date | None, end: date, s: Stats, calls: list[Call],
            lang: Lang) -> str | None:
    """Claude's summary of the stretch, or None if it is unavailable (the caller falls back)."""
    settings = get_settings()
    if not settings.live_ai or not calls:
        return None
    key = (calls[0].member_id, start, end, lang, calls[-1].id, len(calls))
    if key in _cache:
        return _cache[key]

    import anthropic  # only needed in live mode

    notes = "\n".join(
        f"{local_day(c).isoformat()} [{c.status}] {c.summary}" for c in calls[-120:]
    )
    language = "Hindi, in Devanagari script" if lang == "hi" else "English"
    prompt = (
        f"Person: {name}\nPeriod: {start or 'first call'} to {end}\n"
        f"Numbers: {s.model_dump_json()}\n\nCheck-in notes (oldest first):\n{notes}\n\n"
        f"Write the summary in {language}."
    )
    try:
        client = anthropic.Anthropic(api_key=settings.anthropic_api_key, timeout=60.0)
        response = client.beta.messages.create(
            model=MODEL,
            max_tokens=4000,
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
            output_config={"effort": "low"},
            system=SYSTEM,
            messages=[{"role": "user", "content": prompt}],
        )
    except anthropic.APIError as e:  # network, rate limit, bad key: use the template
        log.warning("AI summary failed: %s", e)
        return None
    if response.stop_reason == "refusal":
        return None
    text = "".join(b.text for b in response.content if b.type == "text").strip()
    if text:
        _cache[key] = text
    return text or None


def summarise(name: str, calls: list[Call], start: date | None, end: date, seen: Seen,
              lang: Lang) -> RangeSummary:
    """`calls` are this member's calls in the range, oldest first."""
    first = start or (local_day(calls[0]) if calls else end)
    bucket = bucket_for(first, end)
    s = stats(calls, seen)
    out = RangeSummary(start=start, end=end, bucket=bucket, points=points(calls, bucket, seen),
                       stats=s)
    if seen.summaries:
        text = ai_text(name, start, end, s, calls, lang)
        out.text, out.source = (text, "ai") if text else (template_text(s, lang), "template")
    if seen.transcripts:
        out.quotes = quotes(calls)
    return out
