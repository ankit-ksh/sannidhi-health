"""The language a check-in call is spoken in: the care plan's choice ("hi-IN", "en-IN", ...).

The language model speaks any of them. The fixed lines (the script used with no model, and
the reviewed safety lines) exist in Hindi and English: a Marathi call falls back to Hindi
(same script, widely understood), Tamil and Bengali to English.
"""

NAMES = {"hi-IN": "Hindi", "en-IN": "English", "mr-IN": "Marathi", "ta-IN": "Tamil",
         "bn-IN": "Bengali"}
SCRIPTS = {"hi-IN": "Devanagari", "en-IN": "Latin", "mr-IN": "Devanagari",
           "ta-IN": "Tamil", "bn-IN": "Bengali"}


def code(value: str | None) -> str:
    """A known call language code; Hindi when unset or unknown."""
    return value if value in NAMES else "hi-IN"


def fixed(lang: str) -> str:
    """Which set of fixed lines a call in `lang` uses: "hi" or "en"."""
    return "hi" if SCRIPTS.get(lang) == "Devanagari" else "en"
