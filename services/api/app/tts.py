"""Sannidhi's voice in calls: text to speech by OpenAI, Gemini or Sarvam (Bulbul).

Pick one on the admin page (or VOICE_PROVIDER in .env) together with a voice character.
Empty means the device's own voice (browser speechSynthesis or the phone's), which needs
no key. Every function returns None on failure, so the app falls back to that voice.

Each call line is made in one request (no streaming): lines are short, and the app asks
for the next one only once the member has answered.
"""

import base64
import logging
from dataclasses import dataclass

import httpx

from app import ai_setup
from app.voice import language

log = logging.getLogger("sannidhi.tts")

MAX_CHARS = 1000  # one spoken line; every provider takes at least 2,500
TIMEOUT_S = 25.0
SAMPLE = "नमस्ते, मैं सन्निधि हूँ। आज आप कैसा महसूस कर रहे हैं?"

# The way Sannidhi speaks, for the models that take directions (OpenAI, Gemini).
def style(lang: str = "hi-IN", spoken: str = "") -> str:
    return (f"Speak in warm, gentle, unhurried {spoken or language.name(lang)}, like a caring "
            "nurse on a phone call with an elderly person. Clear words, a kind smile in the "
            "voice.")
SLOW = " Speak slowly, with short pauses: the listener is hard of hearing."


@dataclass(frozen=True)
class Voice:
    id: str
    label: str  # a few words about the voice, from the provider's own docs


@dataclass(frozen=True)
class VoiceProvider:
    name: str
    key: str  # which API key it uses
    model: str  # default model
    default_voice: str
    voices: tuple[Voice, ...]


def _v(*names: str) -> tuple[Voice, ...]:
    return tuple(Voice(n, "") for n in names)


def _described(pairs: str) -> tuple[Voice, ...]:
    return tuple(Voice(*p.split(":")) for p in pairs.split(","))


PROVIDERS: dict[str, VoiceProvider] = {
    # developers.openai.com: 13 built-in voices; marin and cedar are the best quality.
    "openai": VoiceProvider(
        "openai", "openai", "gpt-4o-mini-tts", "marin",
        _v("marin", "cedar", "coral", "sage", "shimmer", "nova", "alloy", "ash", "ballad",
           "echo", "fable", "onyx", "verse")),
    # aistudio.google.com speech generation: 30 prebuilt voices, each with one word.
    "gemini": VoiceProvider(
        "gemini", "gemini", "gemini-3.8-flash-tts", "Vindemiatrix",
        _described(
            "Vindemiatrix:Gentle,Sulafat:Warm,Achernar:Soft,Achird:Friendly,Aoede:Breezy,"
            "Callirrhoe:Easy-going,Umbriel:Easy-going,Despina:Smooth,Algieba:Smooth,"
            "Erinome:Clear,Iapetus:Clear,Schedar:Even,Gacrux:Mature,Kore:Firm,Orus:Firm,"
            "Alnilam:Firm,Leda:Youthful,Zephyr:Bright,Autonoe:Bright,Puck:Upbeat,"
            "Laomedeia:Upbeat,Charon:Informative,Rasalgethi:Informative,"
            "Sadaltager:Knowledgeable,Enceladus:Breathy,Algenib:Gravelly,Fenrir:Excitable,"
            "Pulcherrima:Forward,Zubenelgenubi:Casual,Sadachbia:Lively")),
    # docs.sarvam.ai: Bulbul v3 speakers. Made for Indian languages, Hindi included.
    "sarvam": VoiceProvider(
        "sarvam", "sarvam", "bulbul:v3", "priya",
        _v("priya", "ritu", "neha", "pooja", "simran", "kavya", "ishita", "shreya", "roopa",
           "tanya", "shruti", "suhani", "kavitha", "rupali", "shubh", "aditya", "rahul",
           "rohan", "amit", "dev", "ratan", "varun", "manan", "sumit", "kabir", "aayan",
           "ashutosh", "advait", "anand", "tarun", "sunny", "mani", "gokul", "vijay", "mohit",
           "rehan", "soham")),
}


@dataclass(frozen=True)
class Choice:
    provider: VoiceProvider
    voice: str
    model: str


def choice(provider: str | None = None, voice: str = "", model: str = "") -> Choice | None:
    """The voice in use (or the one given, for a preview). None: the device's own voice,
    either because none is chosen or because its key is missing."""
    c = ai_setup.current()
    p = PROVIDERS.get(c.voice_provider if provider is None else provider)
    if not p or not ai_setup.key(p.key):
        return None
    if provider is None:
        voice, model = c.voice, c.voice_model
    known = {v.id for v in p.voices}
    return Choice(p, voice if voice in known else p.default_voice, model or p.model)


def describe() -> dict[str, str | None]:
    ch = choice()
    return {"voice_provider": ch.provider.name if ch else None,
            "voice": ch.voice if ch else None}


@dataclass(frozen=True)
class Audio:
    data: bytes
    mime: str


def speak(text: str, *, slow: bool = False, ch: Choice | None = None,
          lang: str = "hi-IN", spoken: str = "") -> Audio | None:
    """Audio for one line in `lang` (e.g. "hi-IN", "en-IN"), or None (no voice chosen, or
    the provider failed)."""
    ch = ch or choice()
    text = text.strip()[:MAX_CHARS]
    if not ch or not text:
        return None
    try:
        return synthesize(ch, text, slow, lang, spoken)
    except Exception as e:  # noqa: BLE001 - any failure means "use the device's voice"
        log.warning("%s voice failed: %s", ch.provider.name, e)
        return None


def synthesize(ch: Choice, text: str, slow: bool, lang: str = "hi-IN",
               spoken: str = "") -> Audio:
    """Raises on failure (httpx.HTTPStatusError carries the provider's message). `lang` is
    the language code; `spoken` a language typed in by name, if any."""
    key = ai_setup.key(ch.provider.key)
    with httpx.Client(timeout=TIMEOUT_S) as http:
        if ch.provider.name == "openai":
            res = http.post(
                "https://api.openai.com/v1/audio/speech",
                headers={"Authorization": f"Bearer {key}"},
                json={"model": ch.model, "voice": ch.voice, "input": text,
                      "instructions": style(lang, spoken) + (SLOW if slow else ""),
                      "response_format": "mp3", "speed": 0.9 if slow else 1.0})
            res.raise_for_status()
            return Audio(res.content, "audio/mpeg")

        if ch.provider.name == "sarvam":
            res = http.post(
                "https://api.sarvam.ai/text-to-speech",
                headers={"api-subscription-key": key},
                json={"text": text, "language_code": lang, "speaker": ch.voice,
                      "model": ch.model, "pace": 0.85 if slow else 1.0,
                      "speech_sample_rate": 24000, "output_audio_codec": "mp3"})
            res.raise_for_status()
            return Audio(base64.b64decode(res.json()["audios"][0]), "audio/mpeg")

        # Gemini: the Interactions API answers with a complete WAV (24 kHz mono).
        res = http.post(
            "https://generativelanguage.googleapis.com/v1beta/interactions",
            headers={"x-goog-api-key": key},
            json={"model": ch.model,
                  "input": [{"type": "user_input", "content": [{
                      "type": "text", "text": text,
                      "annotations": [{"type": "speech_metadata",
                                       "style": style(lang, spoken) + (SLOW if slow else "")}]}]}],
                  "response_format": {"type": "audio"},
                  "generation_config": {"speech_config": [{"voice": ch.voice}]}})
        res.raise_for_status()
        audio = _gemini_audio(res.json())
        if not audio:
            raise ValueError("Gemini answered without audio")
        return audio


def _gemini_audio(body: dict) -> Audio | None:
    """The last audio part of the model's output."""
    found = None
    for step in body.get("steps", []):
        if step.get("type") != "model_output":
            continue
        for part in step.get("content", []):
            if part.get("type") == "audio" and part.get("data"):
                found = part
    if not found:
        return None
    return Audio(base64.b64decode(found["data"]), found.get("mime_type") or "audio/wav")


def check(ch: Choice) -> str | None:
    """Make the sample line: None when it worked, else what went wrong."""
    from app.llm import _http_error

    try:
        synthesize(ch, "नमस्ते", False)
    except httpx.HTTPStatusError as e:
        return _http_error(e)
    except Exception as e:  # noqa: BLE001 - shown to the admin as is
        return f"{type(e).__name__}: {e}"[:300]
    return None
