"""The language a check-in call is spoken in: the care plan's choice.

The plan holds a known code ("hi-IN", "en-IN", "gu-IN", ...) or, for any other language,
its name as the Care Lead typed it ("Bhojpuri", "Konkani"). The language model speaks any
of them, following the plan's notes on dialect too.

- Voice and transcription need a code they know: a typed language uses the Hindi ones.
- The fixed lines (the script used with no model, and the reviewed safety lines) exist in
  Hindi and English. Marathi, Gujarati and typed languages fall back to Hindi (widely
  understood); Tamil and Bengali to English.
"""

NAMES = {"hi-IN": "Hindi", "en-IN": "English", "mr-IN": "Marathi", "gu-IN": "Gujarati",
         "ta-IN": "Tamil", "bn-IN": "Bengali"}
SCRIPTS = {"hi-IN": "Devanagari", "en-IN": "Latin", "mr-IN": "Devanagari",
           "gu-IN": "Gujarati", "ta-IN": "Tamil", "bn-IN": "Bengali"}
ENGLISH_FALLBACK = {"en-IN", "ta-IN", "bn-IN"}
MAX_NAME = 40
MAX_NOTES = 300


def code(value: str | None) -> str:
    """The language code for voice and transcription; Hindi for a typed or unset one."""
    return value if value in NAMES else "hi-IN"


def name(value: str | None) -> str:
    """The language's name, for the model: "Gujarati", or the typed one as it is."""
    value = (value or "").strip()
    return NAMES.get(value) or value or "Hindi"


def script(value: str | None) -> str:
    """How the model should write it."""
    known = SCRIPTS.get(value or "")
    return f"{known} script" if known else "the script it is usually written in"


def fixed(value: str | None) -> str:
    """Which set of fixed lines a call in this language uses: "hi" or "en"."""
    return "en" if value in ENGLISH_FALLBACK else "hi"
