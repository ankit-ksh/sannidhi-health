"""Understand short spoken answers in Hindi (Devanagari or romanised) and Indian English.

Rule-based, so it works with no API key. Returns None when unsure: Sannidhi never guesses.
"""

import re

HINDI_NUMBERS = {
    "एक": 1, "दो": 2, "तीन": 3, "चार": 4, "पांच": 5, "पाँच": 5, "छह": 6, "छः": 6, "सात": 7,
    "आठ": 8, "नौ": 9, "दस": 10, "ग्यारह": 11, "बारह": 12,
    "ek": 1, "do": 2, "teen": 3, "char": 4, "chaar": 4, "paanch": 5, "panch": 5,
    "chhe": 6, "che": 6, "saat": 7, "aath": 8, "nau": 9, "das": 10,
    "one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7,
    "eight": 8, "nine": 9, "ten": 10,
}
DEVANAGARI_DIGITS = str.maketrans("०१२३४५६७८९", "0123456789")

YES = ["हाँ", "हां", "जी", "ले ली", "ले लिया", "ली थी", "लिया", "ली है", "बिल्कुल",
       "खाया", "खा लिया", "haan", "han", "ji", "le li", "le liya", "li thi", "liya", "khaya",
       "kha liya", "yes", "yeah", "taken",
       "sure", "ok", "okay", "theek hai", "ठीक है", "boliye", "बोलिए", "बताइए"]
NO = ["नहीं", "नही", "ना", "नहि", "भूल", "छूट", "nahi", "nahin", "nai", "na", "no", "not",
      "bhool", "bhul", "missed", "skip"]
LATER = ["बाद में", "अभी नहीं", "busy", "baad mein", "baad me", "later", "abhi nahi",
         "abhi nahin", "व्यस्त"]
STOP = ["बंद करो", "बंद करें", "बंद कर दीजिए", "band karo", "मत करो फोन", "stop calling",
        "call mat karo"]

# Risk language: any match is treated as a possible risk statement and goes to a human.
RISK = [
    "जीने का मन नहीं", "जीना नहीं", "मर जाऊं", "मर जाऊँ", "मरना चाहता", "मरना चाहती",
    "खत्म कर दूं", "ख़त्म कर दूँ", "सब खत्म", "खुद को नुकसान", "आत्महत्या", "जान दे",
    "jeene ka mann nahi", "jeene ka man nahi", "jeena nahi", "mar jaun", "marna chahta",
    "marna chahti", "khatam kar du", "sab khatam", "suicide", "kill myself", "end my life",
    "want to die", "self harm", "khud ko nuksan",
]
EMERGENCY = ["गिर गया", "गिर गई", "सीने में दर्द", "सांस नहीं", "साँस नहीं", "chest pain",
             "fell down", "gir gaya", "gir gayi", "saans nahi", "sans nahi", "can't breathe"]
CANT_HEAR = ["सुनाई नहीं", "आवाज़ नहीं", "आवाज नहीं", "क्या बोला", "फिर से", "sunai nahi",
             "awaaz nahi", "kya bola", "phir se", "can't hear", "cannot hear", "repeat"]
LOW_WORDS = ["उदास", "अकेला", "अकेली", "थका", "थकी", "बुरा", "परेशान", "दुखी", "udaas", "akela",
             "akeli", "thaka", "thaki", "bura", "pareshan", "dukhi", "sad", "low", "tired",
             "lonely"]
GOOD_WORDS = ["अच्छा", "बढ़िया", "ठीक", "खुश", "accha", "achha", "badhiya", "theek", "khush",
              "good", "fine", "great", "happy"]


WORD = r"[\wऀ-ॿ]"


def _norm(text: str) -> str:
    return " " + text.lower().translate(DEVANAGARI_DIGITS).strip() + " "


def _has(text: str, words: list[str]) -> bool:
    """Whole-word (or whole-phrase) match, so "na" doesn't match inside "sunna"."""
    t = _norm(text)
    return any(re.search(rf"(?<!{WORD}){re.escape(w)}(?!{WORD})", t) for w in words)


def is_risk(text: str) -> bool:
    return _has(text, RISK)


def is_emergency(text: str) -> bool:
    return _has(text, EMERGENCY)


def wants_later(text: str) -> bool:
    return _has(text, LATER)


def wants_stop(text: str) -> bool:
    return _has(text, STOP)


def cant_hear(text: str) -> bool:
    return _has(text, CANT_HEAR)


def yes_no(text: str) -> bool | None:
    no, yes = _has(text, NO), _has(text, YES)
    if no and not yes:
        return False
    if yes and not no:
        return True
    if no and yes:  # "nahi, le li" → the later word usually wins; stay unsure
        return None
    return None


def first_number(text: str) -> float | None:
    t = _norm(text)
    m = re.search(r"(\d+(?:\.\d+)?)", t)
    if m:
        return float(m.group(1))
    best: tuple[int, float] | None = None
    for word, value in HINDI_NUMBERS.items():
        for m in re.finditer(rf"(?<![\wऀ-ॿ]){re.escape(word)}(?![\wऀ-ॿ])", t):
            if best is None or m.start() < best[0]:
                best = (m.start(), float(value))
    return best[1] if best else None


def sleep_hours(text: str) -> float | None:
    n = first_number(text)
    if n is not None and 0 < n <= 14:
        return n
    if _has(text, ["नहीं आई", "नींद नहीं", "neend nahi", "so nahi", "didn't sleep", "no sleep"]):
        return 2.0
    if _has(text, ["अच्छी", "बढ़िया", "achhi", "acchi", "badhiya", "good", "well"]):
        return 7.0
    if _has(text, ["कम", "kam", "थोड़ी", "thodi", "bad", "poor", "बार बार", "baar baar"]):
        return 4.5
    return None


def mood_score(text: str) -> int | None:
    n = first_number(text)
    if n is not None and 1 <= n <= 10:
        return int(round(n))
    low, good = _has(text, LOW_WORDS), _has(text, GOOD_WORDS)
    if low and not good:
        return 3
    if good and not low:
        return 7
    return None
