"""Turn a Care Lead's dictated plan into editable settings.

Rule-based so it works without any API key. A Claude-backed parser can replace
`parse_plan` later behind the same signature.

Example input (dictated with Wispr Flow):
  "Call Monday and Thursday 8 pm in Hindi, ask sleep, medicines, mood;
   alert his mother if mood stays low across two calls."
"""

import re
from dataclasses import dataclass, field

DAYS = {
    "mon": ["monday", "somvar", "सोमवार"],
    "tue": ["tuesday", "mangalvar", "मंगलवार"],
    "wed": ["wednesday", "budhvar", "बुधवार"],
    "thu": ["thursday", "guruvar", "गुरुवार"],
    "fri": ["friday", "shukravar", "शुक्रवार"],
    "sat": ["saturday", "shanivar", "शनिवार"],
    "sun": ["sunday", "ravivar", "रविवार"],
}
DAY_ORDER = list(DAYS)

TOPICS = {
    "sleep": ["sleep", "neend", "नींद"],
    "medicines": ["medicine", "medication", "meds", "dawai", "दवा", "pill"],
    "mood": ["mood", "mann", "मन", "मूड", "feeling"],
    "anxiety": ["anxiety", "anxious", "ghabrahat", "घबराहट", "worry"],
    "memory": ["memory", "dementia", "confusion", "yaad", "याद"],
    "appetite": ["appetite", "food", "khana", "खाना", "eating"],
    "loneliness": ["lonely", "loneliness", "akela", "अकेला"],
}

LANGUAGES = {"hi-IN": ["hindi", "हिंदी"], "en-IN": ["english"], "mr-IN": ["marathi"],
             "gu-IN": ["gujarati", "ગુજરાતી"],
             "ta-IN": ["tamil"], "bn-IN": ["bengali", "bangla"]}


@dataclass
class ParsedPlan:
    days: list[str] = field(default_factory=list)
    time: str | None = None
    language: str | None = None
    topics: list[str] = field(default_factory=list)
    alert_rule: str = ""


def _parse_time(text: str) -> str | None:
    m = re.search(r"\b(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)", text)
    if m:
        hour, minute, half = int(m.group(1)) % 12, int(m.group(2) or 0), m.group(3)[0]
        if half == "p":
            hour += 12
        return f"{hour:02d}:{minute:02d}"
    m = re.search(r"\b([01]?\d|2[0-3]):([0-5]\d)\b", text)
    return f"{int(m.group(1)):02d}:{m.group(2)}" if m else None


def parse_plan(dictation: str) -> ParsedPlan:
    text = dictation.lower()
    plan = ParsedPlan()

    if "daily" in text or "every day" in text or "roz" in text:
        plan.days = DAY_ORDER.copy()
    elif "weekday" in text:
        plan.days = DAY_ORDER[:5]
    else:
        plan.days = [d for d, words in DAYS.items() if any(w in text for w in words)]

    plan.time = _parse_time(text)
    plan.language = next(
        (code for code, words in LANGUAGES.items() if any(w in text for w in words)), None
    )
    plan.topics = [t for t, words in TOPICS.items() if any(w in text for w in words)]

    m = re.search(r"((?:alert|inform|tell|notify)\b[^.;\n]*)", dictation, flags=re.IGNORECASE)
    if m:
        plan.alert_rule = m.group(1).strip().rstrip(".")
    return plan
