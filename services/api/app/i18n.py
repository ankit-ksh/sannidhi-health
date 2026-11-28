"""The viewer's language: Hindi (Devanagari) or English, one at a time.

The app sends `Accept-Language: hi` or `en`; anything else falls back to English.
A middleware keeps it in a context variable so response models can localise names.
"""

from contextvars import ContextVar
from typing import Annotated, Literal

from fastapi import Header
from pydantic import PlainSerializer

Lang = Literal["en", "hi"]

current_lang: ContextVar[Lang] = ContextVar("current_lang", default="en")


def parse_lang(header: str | None) -> Lang:
    first = (header or "").split(",")[0].strip().lower()
    return "hi" if first.startswith("hi") else "en"


def request_lang(accept_language: str | None = Header(default=None)) -> Lang:
    return parse_lang(accept_language)


# Demo people and places in Devanagari. Real accounts will store names as people write
# them; this only covers the seeded demo so a Hindi screen has no romanised Hindi.
DEMO_HI: dict[str, str] = {
    "Dr. Meera Kulkarni": "डॉ. मीरा कुलकर्णी",
    "Psychiatrist, Pune": "मनोचिकित्सक, पुणे",
    "Sunita Sharma": "सुनीता शर्मा",
    "Ravi's mother": "रवि की माँ",
    "Arjun Mehta": "अर्जुन मेहता",
    "Ravi's friend": "रवि का दोस्त",
    "Priya Iyer": "प्रिया अय्यर",
    "Kamla ji's daughter": "कमला जी की बेटी",
    "Ravi Sharma": "रवि शर्मा",
    "Kamla Iyer": "कमला अय्यर",
    "Farida Khan": "फ़रीदा ख़ान",
    "Member": "सदस्य",
    "Ravi": "रवि",
    "Kamla ji": "कमला जी",
    "Farida ji": "फ़रीदा जी",
    "Pune": "पुणे",
    "Chennai": "चेन्नई",
    "Hyderabad": "हैदराबाद",
    "Depression (moderate)": "अवसाद (मध्यम)",
    "Early dementia; hard of hearing": "शुरुआती डिमेंशिया; कम सुनाई देता है",
    "Generalised anxiety": "सामान्य चिंता विकार",
    "Mother": "माँ",
    "Friend": "दोस्त",
    "Daughter": "बेटी",
}


def localize(text: str, lang: Lang | None = None) -> str:
    """A demo name, title or place in the viewer's language (unknown text is unchanged)."""
    if (lang or current_lang.get()) == "hi":
        return DEMO_HI.get(text, text)
    return text


def _serialize(text: str) -> str:
    return localize(text)


# Use for names, titles, places and relations in response models.
LocalText = Annotated[str, PlainSerializer(_serialize, return_type=str)]
