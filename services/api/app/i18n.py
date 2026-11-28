"""The viewer's language: Hindi (Devanagari) or English, one at a time.

The app sends `Accept-Language: hi` or `en`; anything else falls back to English.
"""

from typing import Literal

from fastapi import Header

Lang = Literal["en", "hi"]


def parse_lang(header: str | None) -> Lang:
    first = (header or "").split(",")[0].strip().lower()
    return "hi" if first.startswith("hi") else "en"


def request_lang(accept_language: str | None = Header(default=None)) -> Lang:
    return parse_lang(accept_language)
