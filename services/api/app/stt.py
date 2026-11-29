"""The member's answers as text: speech to text on the server.

The app records each answer itself (its own voice detection, so it can also tell when the
member talks over Sannidhi) and sends it here. Uses the first provider with a key:
Sarvam (Saaras, made for Indian languages), then OpenAI, then Gemini. With none, the app
falls back to the browser's or phone's own recogniser.
"""

import base64
import logging
from dataclasses import dataclass

import httpx

from app import ai_setup

log = logging.getLogger("sannidhi.stt")

TIMEOUT_S = 30.0
MAX_BYTES = 5 * 1024 * 1024  # about 2.5 minutes of 16 kHz WAV; answers are far shorter


@dataclass(frozen=True)
class Hearer:
    name: str
    model: str


HEARERS = (
    Hearer("sarvam", "saaras:v4"),
    Hearer("openai", "gpt-transcribe"),
    # Gemini hears audio through its OpenAI-compatible chat endpoint.
    Hearer("gemini", "gemini-flash-lite-latest"),
)


def active() -> Hearer | None:
    return next((h for h in HEARERS if ai_setup.key(h.name)), None)


def describe() -> dict[str, str | None]:
    h = active()
    return {"hearing": h.name if h else None}


def transcribe(wav: bytes) -> str | None:
    """What was said (Devanagari for Hindi), "" for nothing, None when it failed."""
    h = active()
    if not h:
        return None
    try:
        return _transcribe(h, wav).strip()
    except Exception as e:  # noqa: BLE001 - the app shows "could not hear" and listens again
        log.warning("%s speech to text failed: %s", h.name, e)
        return None


def _transcribe(h: Hearer, wav: bytes) -> str:
    key = ai_setup.key(h.name)
    with httpx.Client(timeout=TIMEOUT_S) as http:
        if h.name == "sarvam":
            res = http.post(
                "https://api.sarvam.ai/speech-to-text",
                headers={"api-subscription-key": key},
                files={"file": ("answer.wav", wav, "audio/wav")},
                data={"model": h.model, "language_code": "hi-IN", "mode": "transcribe"})
            res.raise_for_status()
            return res.json().get("transcript") or ""

        if h.name == "openai":
            res = http.post(
                "https://api.openai.com/v1/audio/transcriptions",
                headers={"Authorization": f"Bearer {key}"},
                files={"file": ("answer.wav", wav, "audio/wav")},
                data={"model": h.model,
                      "prompt": "An elderly person answering a health check-in call, "
                                "mostly in Hindi. Write Hindi in Devanagari."})
            res.raise_for_status()
            return res.json().get("text") or ""

        res = http.post(
            "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
            headers={"Authorization": f"Bearer {key}"},
            json={"model": h.model, "messages": [{"role": "user", "content": [
                {"type": "text",
                 "text": "Write down exactly what is said in this audio, in the language "
                         "spoken (Hindi in Devanagari). Only the words, nothing else. "
                         "If nobody speaks, reply with nothing."},
                {"type": "input_audio",
                 "input_audio": {"data": base64.b64encode(wav).decode(), "format": "wav"}},
            ]}]})
        res.raise_for_status()
        return res.json()["choices"][0]["message"].get("content") or ""
