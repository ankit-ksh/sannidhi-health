"""A member's calls over a chosen stretch of time: the mood chart, the numbers, and a short
written summary.

The numbers are always computed here. The written summary comes from a language model when
a key is set (live mode) and from a plain template otherwise, so the page works with no key
at all. A model's summary is saved against the exact calls it covers: opening the same
period again reuses it, a new call makes a fresh one, and the page can ask to redo it.
"""

import hashlib
import logging
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from statistics import mean
from zoneinfo import ZoneInfo

from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import llm
from app.i18n import Lang
from app.models import Call, SavedSummary

log = logging.getLogger(__name__)
IST = ZoneInfo("Asia/Kolkata")
RANK = {"green": 0, "amber": 1, "red": 2}


class Point(BaseModel):
    start: date  # first day of the bucket
    calls: int
    mood: float | None = None
    status: str | None = None  # the most serious status in the bucket
    meds_missed: int = 0  # calls in the bucket where medicines were missed
    meds_known: int = 0  # calls in the bucket that asked about medicines
    sleep: float | None = None  # average hours
    speech_rate: float | None = None  # syllables a second, from the raw audio
    pause_ratio: float | None = None  # share of the answer spent silent, 0..1


class Stats(BaseModel):
    calls: int
    mood: float | None = None
    mood_change: float | None = None  # second half minus first half
    sleep: float | None = None
    sleep_change: float | None = None
    meds_taken: int = 0
    meds_known: int = 0
    attention: int = 0  # calls that were amber or red
    watch: int = 0  # calls with no alert that still had a low mood or missed medicines


class Quote(BaseModel):
    day: date
    text: str


class RangeSummary(BaseModel):
    start: date | None
    end: date
    bucket: str  # day | week | month
    points: list[Point]
    stats: Stats
    text: str | None = None
    source: str | None = None  # ai | template
    made_at: datetime | None = None  # when the model wrote it (saved summaries only)
    can_redo: bool = False  # a model is set up, so the summary can be written again
    quotes: list[Quote] = []


@dataclass
class Seen:
    """What this person may see (from their access level)."""

    status: bool
    scores: bool
    summaries: bool
    transcripts: bool
    speech: bool = False  # pace and pauses measured from the voice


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


def rough(c: Call) -> bool:
    """A call that went badly on its own, even if it was not (yet) a pattern."""
    return (c.mood is not None and c.mood <= 4) or c.meds_taken is False


def points(calls: list[Call], bucket: str, seen: Seen) -> list[Point]:
    groups: dict[date, list[Call]] = {}
    for c in calls:
        groups.setdefault(bucket_start(local_day(c), bucket), []).append(c)
    out = []
    for start in sorted(groups):
        group = groups[start]
        worst = max((c.status for c in group), key=lambda s: RANK.get(s, 0))

        def avg(field: str, digits: int = 1, group: list[Call] = group) -> float | None:
            values = [getattr(c, field) for c in group if getattr(c, field) is not None]
            return round(mean(values), digits) if values else None

        p = Point(start=start, calls=len(group), status=worst if seen.status else None)
        if seen.scores:
            p.mood, p.sleep = avg("mood"), avg("sleep_hours")
            p.meds_missed = sum(c.meds_taken is False for c in group)
            p.meds_known = sum(c.meds_taken is not None for c in group)
        if seen.speech:
            p.speech_rate, p.pause_ratio = avg("speech_rate"), avg("pause_ratio", 2)
        out.append(p)
    return out


def stats(calls: list[Call], seen: Seen) -> Stats:
    s = Stats(calls=len(calls))
    if seen.status:
        s.attention = sum(c.status in ("amber", "red") for c in calls)
        s.watch = sum(c.status == "green" and rough(c) for c in calls)
    if seen.scores:
        s.mood = _avg([c.mood for c in calls if c.mood is not None])
        s.mood_change = _change(calls, "mood")
        s.sleep = _avg([c.sleep_hours for c in calls if c.sleep_hours is not None])
        s.sleep_change = _change(calls, "sleep_hours")
        known = [c.meds_taken for c in calls if c.meds_taken is not None]
        s.meds_known, s.meds_taken = len(known), sum(known)
    return s


def quotes(calls: list[Call], limit: int = 3) -> list[Quote]:
    """Their own words with the day they said them, most recent first, without repeats."""
    out: list[Quote] = []
    for c in reversed(calls):
        q = (c.key_quote or "").strip()
        if q and all(q != o.text for o in out):
            out.append(Quote(day=local_day(c), text=q))
        if len(out) == limit:
            break
    return out


# --- the written summary -----------------------------------------------------------------

def _trend(change: float | None, lang: Lang, unit: str = "") -> str:
    """How the second half of the period compares with the first half."""
    if change is None or abs(change) < 0.5:
        return "about the same all through" if lang == "en" else "पूरे समय में ज़्यादा बदलाव नहीं"
    if lang == "en":
        way = "higher" if change > 0 else "lower"
        unit = unit.rstrip("s") if unit.endswith("points") and abs(change) == 1 else unit
        return f"{abs(change):g}{unit} {way} in the second half of the period than the first"
    way = "ज़्यादा" if change > 0 else "कम"
    return f"पहले आधे से दूसरे आधे में {abs(change):g}{unit} {way}"


def opener(name: str, s: Stats, lang: Lang) -> str:
    """One plain sentence on how they have been, before any numbers."""
    dipped = s.mood_change is not None and s.mood_change <= -1
    if lang == "en":
        if s.attention:
            return f"{name} has had a harder stretch."
        if dipped:
            return f"{name} has been a little lower lately."
        return f"{name} has been steady."
    if s.attention:
        return f"इस दौरान {name} के कुछ दिन मुश्किल रहे।"
    if dipped:
        return f"हाल में {name} का मूड कुछ कम रहा है।"
    return f"इस दौरान {name} का हाल स्थिर रहा।"


def template_text(s: Stats, lang: Lang, name: str = "") -> str:
    """A plain, factual summary from the numbers alone (demo mode, or if the AI fails)."""
    if not s.calls:
        return ("No calls in this period." if lang == "en" else "इस दौरान कोई कॉल नहीं हुई।")
    parts: list[str] = []
    first = opener(name, s, lang) if name else None
    if first:
        parts.append(first)
    if lang == "en":
        parts.append(f"{s.calls} call{'s' if s.calls != 1 else ''} in this period.")
        if s.mood is not None:
            parts.append(f"Mood averaged {s.mood:.1f} out of 10, "
                         f"{_trend(s.mood_change, lang, ' points')}.")
        if s.sleep is not None:
            parts.append(f"Sleep averaged {s.sleep:.1f} hours, "
                         f"{_trend(s.sleep_change, lang, ' h')}.")
        if s.meds_known:
            parts.append(f"Medicines were taken on {s.meds_taken} of {s.meds_known} calls.")
        if s.attention:
            parts.append(f"{s.attention} call{'s' if s.attention != 1 else ''} needed attention.")
        elif s.calls:
            parts.append("No call needed attention.")
        if s.watch:
            parts.append(f"{s.watch} other call{'s' if s.watch != 1 else ''} had a low mood or "
                         "missed medicines, worth watching.")
    else:
        parts.append(f"इस दौरान {s.calls} कॉल हुईं।")
        if s.mood is not None:
            parts.append(f"मूड औसतन 10 में से {s.mood:.1f} रहा, "
                         f"{_trend(s.mood_change, lang, ' अंक')}।")
        if s.sleep is not None:
            parts.append(f"नींद औसतन {s.sleep:.1f} घंटे रही, "
                         f"{_trend(s.sleep_change, lang, ' घंटे')}।")
        if s.meds_known:
            parts.append(f"{s.meds_known} में से {s.meds_taken} कॉल पर दवाई ली गई थी।")
        if s.attention:
            parts.append(f"{s.attention} कॉल पर ध्यान देने की ज़रूरत थी।")
        else:
            parts.append("किसी कॉल पर ध्यान देने की ज़रूरत नहीं थी।")
        if s.watch:
            parts.append(f"{s.watch} और कॉल में मूड कम था या दवाई छूटी थी, इन पर नज़र रखें।")
    return " ".join(parts)


SYSTEM = """You write short check-in summaries for a care team in India. You get the \
numbers for one person over a stretch of time and the notes from each phone check-in.

Write 3 to 4 plain sentences: how they have been overall, what changed and when, and \
anything the care team should look at. Use only what the notes and numbers say; do not \
guess at causes or give medical advice. No headings, lists or markdown. Calm, kind, \
factual. Refer to the person by name."""

def calls_key(calls: list[Call]) -> str:
    """Which calls a summary covers: the same calls give the same key, whatever the dates."""
    return hashlib.sha256(",".join(str(c.id) for c in calls).encode()).hexdigest()


def ai_text(name: str, start: date | None, end: date, s: Stats, calls: list[Call],
            lang: Lang) -> str | None:
    """The model's summary of the stretch, or None if it is unavailable (the caller falls back)."""
    if not llm.live() or not calls:
        return None
    notes = "\n".join(
        f"{local_day(c).isoformat()} [{c.status}] {c.summary}" for c in calls[-120:]
    )
    language = "Hindi, in Devanagari script" if lang == "hi" else "English"
    prompt = (
        f"Person: {name}\nPeriod: {start or 'first call'} to {end}\n"
        f"Numbers: {s.model_dump_json()}\n\nCheck-in notes (oldest first):\n{notes}\n\n"
        f"Write the summary in {language}."
    )
    return llm.ask_text(SYSTEM, prompt, timeout=60.0, smart=True) or None


def written(db: Session, name: str, calls: list[Call], start: date | None, end: date,
            s: Stats, lang: Lang, *, redo: bool = False) -> SavedSummary | None:
    """The saved summary for these calls, written (and saved) now if there is none yet or
    `redo` asks for a new one. None when no model is available."""
    if not calls:
        return None
    key = calls_key(calls)
    saved = db.scalars(select(SavedSummary).where(
        SavedSummary.member_id == calls[0].member_id, SavedSummary.lang == lang,
        SavedSummary.calls_key == key,
    )).first()
    if saved and not redo:
        return saved
    text = ai_text(name, start, end, s, calls, lang)
    if not text:
        return saved  # keep the old one rather than nothing
    if saved:
        saved.text, saved.made_at = text, datetime.now(IST)
    else:
        saved = SavedSummary(member_id=calls[0].member_id, lang=lang, calls_key=key, text=text,
                             made_at=datetime.now(IST))
        db.add(saved)
    db.commit()
    return saved


def summarise(db: Session, name: str, calls: list[Call], start: date | None, end: date,
              seen: Seen, lang: Lang, short_name: str = "", *, redo: bool = False) -> RangeSummary:
    """`calls` are this member's calls in the range, oldest first. `short_name` is what
    people call them ("Kamla ji"), used in the plain summary."""
    first = start or (local_day(calls[0]) if calls else end)
    bucket = bucket_for(first, end)
    s = stats(calls, seen)
    out = RangeSummary(start=start, end=end, bucket=bucket, points=points(calls, bucket, seen),
                       stats=s)
    if seen.summaries:
        out.can_redo = llm.live() and bool(calls)
        saved = written(db, name, calls, start, end, s, lang, redo=redo)
        if saved:
            out.text, out.source, out.made_at = saved.text, "ai", saved.made_at
        else:
            out.text, out.source = template_text(s, lang, short_name or name), "template"
    if seen.transcripts:
        out.quotes = quotes(calls)
    return out
