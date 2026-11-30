"""The member's answers as text: speech to text on the server.

The app records each answer itself (its own voice detection, so it can also tell when the
member talks over Sannidhi) and sends it here. Wispr Flow writes the transcript first: it
is given the call so far and the names in it, so short answers and names come out right.
If Wispr has no key or fails, the next provider with a key takes over: Sarvam (Saaras,
made for Indian languages), then OpenAI, then Gemini. With none, the app uses the
browser's or phone's own recogniser.

Wispr tidies speech (it drops "um"s and pauses). That is right for a transcript; the
voice measures (pauses, pace, pitch) come from the raw audio instead (app.voice.analysis).
"""

import base64
import logging
from dataclasses import dataclass, field

import httpx

from app import ai_setup
from app.voice import language

log = logging.getLogger("sannidhi.stt")

TIMEOUT_S = 30.0
MAX_BYTES = 5 * 1024 * 1024  # about 2.5 minutes of 16 kHz WAV; answers are far shorter
WISPR_URL = "https://platform-api.wisprflow.ai/api/v1/dash/api"


@dataclass(frozen=True)
class Hearer:
    name: str
    model: str


HEARERS = (
    Hearer("wispr", "flow"),
    Hearer("sarvam", "saaras:v4"),
    Hearer("openai", "gpt-transcribe"),
    # Gemini hears audio through its OpenAI-compatible chat endpoint.
    Hearer("gemini", "gemini-flash-lite-latest"),
)


@dataclass
class Context:
    """What helps a transcriber: the call so far and the names that may come up."""

    call_id: str = ""
    names: list[str] = field(default_factory=list)
    # The last few lines: {"who": "sannidhi" | "member", "text": ...}
    turns: list[dict] = field(default_factory=list)
    lang: str = "hi-IN"  # the call's language code
    spoken: str = ""  # a language typed into the plan by name; lang is then only a guess


def available() -> list[Hearer]:
    return [h for h in HEARERS if ai_setup.key(h.name)]


def active() -> Hearer | None:
    return next(iter(available()), None)


def describe() -> dict[str, str | None]:
    h = active()
    return {"hearing": h.name if h else None}


def transcribe(wav: bytes, context: Context | None = None) -> str | None:
    """What was said (Devanagari for Hindi), "" for nothing, None when every provider
    failed. Each provider with a key is tried in turn."""
    for h in available():
        try:
            return _transcribe(h, wav, context or Context()).strip()
        except Exception as e:  # noqa: BLE001 - try the next one
            log.warning("%s speech to text failed: %s", h.name, e)
    return None


def check(name: str) -> str | None:
    """Transcribe half a second of silence with one provider: None when it worked."""
    from app.llm import _http_error

    h = next(x for x in HEARERS if x.name == name)
    try:
        _transcribe(h, silence_wav(0.5), Context())
    except httpx.HTTPStatusError as e:
        return _http_error(e)
    except Exception as e:  # noqa: BLE001 - shown to the admin as is
        return f"{type(e).__name__}: {e}"[:300]
    return None


def silence_wav(seconds: float, rate: int = 16000) -> bytes:
    import io
    import wave

    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(b"\x00\x00" * int(rate * seconds))
    return buf.getvalue()


def _said_in(ctx: Context) -> str:
    return ctx.spoken or language.name(ctx.lang)


def _transcribe(h: Hearer, wav: bytes, ctx: Context) -> str:
    key = ai_setup.key(h.name)
    with httpx.Client(timeout=TIMEOUT_S) as http:
        if h.name == "wispr":
            # api-docs.wisprflow.ai: base64 16 kHz WAV; a short language list narrows the
            # guess (the members speak Hindi, often with English words mixed in).
            context: dict = {"app": {"name": "Sannidhi Health check-in call", "type": "other"}}
            if ctx.names:
                context["dictionary_context"] = ctx.names
            if ctx.turns:
                context["conversation"] = {
                    "id": ctx.call_id or "call",
                    "participants": ["Sannidhi", "member"],
                    "messages": [
                        {"role": "assistant" if t["who"] == "sannidhi" else "user",
                         "content": t["text"]} for t in ctx.turns],
                }
            res = http.post(WISPR_URL, headers={"Authorization": f"Bearer {key}"},
                            json={"audio": base64.b64encode(wav).decode(),
                                  "language": list(dict.fromkeys([ctx.lang[:2], "en"])),
                                  "context": context})
            res.raise_for_status()
            return res.json().get("text") or ""

        if h.name == "sarvam":
            res = http.post(
                "https://api.sarvam.ai/speech-to-text",
                headers={"api-subscription-key": key},
                files={"file": ("answer.wav", wav, "audio/wav")},
                data={"model": h.model, "language_code": ctx.lang, "mode": "transcribe"})
            res.raise_for_status()
            return res.json().get("transcript") or ""

        if h.name == "openai":
            res = http.post(
                "https://api.openai.com/v1/audio/transcriptions",
                headers={"Authorization": f"Bearer {key}"},
                files={"file": ("answer.wav", wav, "audio/wav")},
                data={"model": h.model,
                      **({} if ctx.spoken else {"language": ctx.lang[:2]}),
                      "prompt": "An elderly person answering a health check-in call, in "
                                f"{_said_in(ctx)}, perhaps with English words. "
                                f"Write it in {language.script(ctx.lang)}."})
            res.raise_for_status()
            return res.json().get("text") or ""

        res = http.post(
            "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
            headers={"Authorization": f"Bearer {key}"},
            json={"model": h.model, "messages": [{"role": "user", "content": [
                {"type": "text",
                 "text": "Write down exactly what is said in this audio, in the language "
                         f"spoken (most likely {_said_in(ctx)}, in "
                         f"{language.script(ctx.lang)}). Only the words, nothing else. "
                         "If nobody speaks, reply with nothing."},
                {"type": "input_audio",
                 "input_audio": {"data": base64.b64encode(wav).decode(), "format": "wav"}},
            ]}]})
        res.raise_for_status()
        return res.json()["choices"][0]["message"].get("content") or ""
