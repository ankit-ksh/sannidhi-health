"""The AI setup: which provider and models to use, Sannidhi's voice, and the API keys.

It comes from two places. The .env file (or the host's secret settings) is the base, and
the admin page can override any part of it. Keys saved from the admin page are encrypted
with a key made from ADMIN_TOKEN, and are never sent back in full: only a short hint.

The admin endpoints are off unless ADMIN_TOKEN is set on the server. The token lives only
in the server's environment; the admin page asks for it and sends it with each request.
"""

import base64
import contextlib
import contextvars
import hashlib
import hmac
import json
import logging
import time
from dataclasses import dataclass, field
from datetime import UTC, datetime

from cryptography.fernet import Fernet, InvalidToken
from fastapi import APIRouter, Depends, Header, HTTPException, Request, Response
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import SessionLocal, get_db
from app.models import AiSetup

log = logging.getLogger("sannidhi.ai_setup")

PROVIDER_NAMES = ("anthropic", "openai", "gemini", "openrouter")  # language models
VOICE_NAMES = ("openai", "gemini", "sarvam")  # Sannidhi's voice (app.tts)
KEY_NAMES = ("wispr", *PROVIDER_NAMES, "sarvam")
MIN_TOKEN = 16  # shorter tokens are too easy to guess; the admin page stays off
CACHE_SECONDS = 30


@dataclass(frozen=True)
class AiConfig:
    """What the AI layer uses: the .env values with any admin overrides on top."""

    provider: str = ""  # empty = the first provider with a key
    model: str = ""
    summary_model: str = ""
    voice_provider: str = ""  # empty = the device's own voice
    voice: str = ""  # the character; empty = the provider's default
    voice_model: str = ""
    keys: dict[str, str] = field(default_factory=dict)
    # Where each key came from, for the admin page: "admin" | "env"
    key_source: dict[str, str] = field(default_factory=dict)


# ---------- reading the setup ----------

def _env() -> AiConfig:
    s = get_settings()
    keys = {"anthropic": s.anthropic_api_key, "openai": s.openai_api_key,
            "gemini": s.gemini_api_key, "openrouter": s.openrouter_api_key,
            "sarvam": getattr(s, "sarvam_api_key", ""),
            "wispr": getattr(s, "wispr_api_key", "")}
    keys = {k: v for k, v in keys.items() if v}
    return AiConfig(provider=s.llm_provider.strip().lower(), model=s.llm_model,
                    summary_model=s.llm_summary_model,
                    voice_provider=getattr(s, "voice_provider", "").strip().lower(),
                    voice=getattr(s, "voice_name", "").strip(),
                    voice_model=getattr(s, "voice_model", "").strip(),
                    keys=keys, key_source={k: "env" for k in keys})


def _fernet(token: str) -> Fernet:
    digest = hashlib.sha256(b"sannidhi-ai-setup:" + token.encode()).digest()
    return Fernet(base64.urlsafe_b64encode(digest))


def _saved_keys(row: AiSetup) -> dict[str, str]:
    """The keys saved from the admin page. Unreadable (ADMIN_TOKEN changed) = none."""
    token = get_settings().admin_token
    if not row.keys_encrypted or not token:
        return {}
    try:
        return json.loads(_fernet(token).decrypt(row.keys_encrypted.encode()))
    except (InvalidToken, ValueError):
        log.warning("saved AI keys could not be read (was ADMIN_TOKEN changed?)")
        return {}


def _merge(base: AiConfig, row: AiSetup | None) -> AiConfig:
    if row is None:
        return base
    saved = _saved_keys(row)
    keys = {**base.keys, **saved}
    source = {**base.key_source, **{k: "admin" for k in saved}}
    return AiConfig(provider=row.provider or base.provider, model=row.model or base.model,
                    summary_model=row.summary_model or base.summary_model,
                    voice_provider=row.voice_provider or base.voice_provider,
                    voice=row.voice or base.voice,
                    voice_model=row.voice_model or base.voice_model,
                    keys=keys, key_source=source)


_cache: tuple[float, AiConfig] | None = None


def current() -> AiConfig:
    """The setup in use now. Cached briefly; saving from the admin page clears the cache."""
    global _cache
    if _cache and time.monotonic() - _cache[0] < CACHE_SECONDS:
        return _cache[1]
    base = _env()
    try:
        with SessionLocal() as db:
            config = _merge(base, db.get(AiSetup, 1))
    except Exception:  # noqa: BLE001 - no table yet (first start, tests): use .env alone
        config = base
    _cache = (time.monotonic(), config)
    return config


def forget() -> None:
    global _cache
    _cache = None


# Keys typed on the admin page but not saved yet, while one test or preview runs with them.
_trying: contextvars.ContextVar[dict[str, str] | None] = contextvars.ContextVar(
    "trying", default=None)


def key(name: str) -> str:
    """The API key for `name` in use now ("" = none)."""
    return (_trying.get() or {}).get(name) or current().keys.get(name, "")


@contextlib.contextmanager
def trying(keys: dict[str, str]):
    """Use these keys (where not empty) for the code inside, without saving them."""
    reset = _trying.set({k: v.strip() for k, v in keys.items() if v.strip()})
    try:
        yield
    finally:
        _trying.reset(reset)


# ---------- the admin endpoints ----------

router = APIRouter(prefix="/api/admin/ai", tags=["admin"])

_failures: dict[str, list[float]] = {}


def require_admin(request: Request, x_admin_token: str = Header(default="")) -> str:
    """The request carries ADMIN_TOKEN. Off (404) when the server has no token set."""
    token = get_settings().admin_token
    if not token:
        raise HTTPException(404, "The admin page is off. Set ADMIN_TOKEN on the server.")
    if len(token) < MIN_TOKEN:
        raise HTTPException(503, f"ADMIN_TOKEN must be at least {MIN_TOKEN} characters.")
    ip = request.client.host if request.client else "?"
    now = time.monotonic()
    recent = [t for t in _failures.get(ip, []) if now - t < 600]
    if len(recent) >= 5:
        raise HTTPException(429, "Too many wrong tokens. Try again in a few minutes.")
    if not hmac.compare_digest(x_admin_token.encode(), token.encode()):
        _failures[ip] = [*recent, now]
        raise HTTPException(401, "Wrong admin token.")
    _failures.pop(ip, None)
    return token


class KeyState(BaseModel):
    set: bool
    hint: str | None = None  # the last four characters, e.g. "…a1b2"
    source: str | None = None  # admin | env


class ProviderInfo(BaseModel):
    name: str
    fast: str  # default model for calls and notes
    smart: str  # default model for summaries


class VoiceInfo(BaseModel):
    id: str
    label: str


class VoiceProviderInfo(BaseModel):
    name: str
    key: str  # which API key it needs
    model: str  # default model
    default_voice: str
    voices: list[VoiceInfo]


class AiSetupOut(BaseModel):
    # What the admin page has saved ("" = use .env or the provider's default)
    provider: str
    model: str
    summary_model: str
    voice_provider: str
    voice: str
    voice_model: str
    keys: dict[str, KeyState]
    # What is in use now
    live: bool
    active_provider: str | None
    active_model: str | None
    active_summary_model: str | None
    active_voice_provider: str | None  # None = the device's own voice
    active_voice: str | None
    active_hearing: str | None  # who writes call transcripts; None = the device
    providers: list[ProviderInfo]
    voice_providers: list[VoiceProviderInfo]
    saved_at: datetime | None


class AiSetupIn(BaseModel):
    provider: str | None = None
    model: str | None = None
    summary_model: str | None = None
    voice_provider: str | None = None
    voice: str | None = None
    voice_model: str | None = None
    # A new key replaces the saved one; "" removes the saved one; leave out to keep it.
    keys: dict[str, str] = {}


class AiTestIn(BaseModel):
    key: str  # which API key to try: one of KEY_NAMES
    value: str = ""  # a key typed but not saved yet; empty = the one in use


class AiTestOut(BaseModel):
    ok: bool
    provider: str | None
    model: str | None
    ms: int | None = None
    error: str | None = None


class VoicePreviewIn(BaseModel):
    provider: str
    voice: str = ""
    model: str = ""
    keys: dict[str, str] = {}  # typed but not saved yet


def _out(row: AiSetup | None) -> AiSetupOut:
    from app import llm, stt, tts

    config = current()
    p = llm.active()
    hearer = stt.active()
    voice = tts.choice()
    return AiSetupOut(
        provider=row.provider if row else "",
        model=row.model if row else "",
        summary_model=row.summary_model if row else "",
        voice_provider=row.voice_provider if row else "",
        voice=row.voice if row else "",
        voice_model=row.voice_model if row else "",
        keys={
            name: KeyState(set=True, hint=f"…{config.keys[name][-4:]}",
                           source=config.key_source.get(name))
            if config.keys.get(name) else KeyState(set=False)
            for name in KEY_NAMES
        },
        live=p is not None,
        active_provider=p.name if p else None,
        active_model=llm.model_for(p, False) if p else None,
        active_summary_model=llm.model_for(p, True) if p else None,
        active_voice_provider=voice.provider.name if voice else None,
        active_voice=voice.voice if voice else None,
        active_hearing=hearer.name if hearer else None,
        providers=[ProviderInfo(name=v.name, fast=v.fast, smart=v.smart)
                   for v in llm.PROVIDERS.values()],
        voice_providers=[
            VoiceProviderInfo(name=v.name, key=v.key, model=v.model,
                              default_voice=v.default_voice,
                              voices=[VoiceInfo(id=x.id, label=x.label) for x in v.voices])
            for v in tts.PROVIDERS.values()],
        saved_at=row.saved_at if row else None,
    )


@router.get("", response_model=AiSetupOut)
def read_setup(_: str = Depends(require_admin), db: Session = Depends(get_db)) -> AiSetupOut:
    return _out(db.get(AiSetup, 1))


@router.put("", response_model=AiSetupOut)
def save_setup(body: AiSetupIn, token: str = Depends(require_admin),
               db: Session = Depends(get_db)) -> AiSetupOut:
    if body.provider and body.provider not in PROVIDER_NAMES:
        raise HTTPException(422, f"Provider must be one of {', '.join(PROVIDER_NAMES)}.")
    if body.voice_provider and body.voice_provider not in VOICE_NAMES:
        raise HTTPException(422, f"Voice must be one of {', '.join(VOICE_NAMES)}.")
    unknown = set(body.keys) - set(KEY_NAMES)
    if unknown:
        raise HTTPException(422, f"Unknown provider key: {', '.join(sorted(unknown))}.")
    row = db.get(AiSetup, 1) or AiSetup(id=1)
    if body.provider is not None:
        row.provider = body.provider.strip().lower()
    if body.model is not None:
        row.model = body.model.strip()
    if body.summary_model is not None:
        row.summary_model = body.summary_model.strip()
    if body.voice_provider is not None:
        row.voice_provider = body.voice_provider.strip().lower()
    if body.voice is not None:
        row.voice = body.voice.strip()
    if body.voice_model is not None:
        row.voice_model = body.voice_model.strip()
    if body.keys:
        keys = _saved_keys(row) if row.keys_encrypted else {}
        for name, value in body.keys.items():
            if value.strip():
                keys[name] = value.strip()
            else:
                keys.pop(name, None)
        row.keys_encrypted = (_fernet(token).encrypt(json.dumps(keys).encode()).decode()
                              if keys else "")
    row.saved_at = datetime.now(UTC)
    db.add(row)
    db.commit()
    forget()
    return _out(row)


@router.post("/test", response_model=AiTestOut)
def test_key(body: AiTestIn, _: str = Depends(require_admin)) -> AiTestOut:
    """One tiny request with one API key (saved, or typed and not saved yet).

    A language model key asks its model for one word: the model in use when this is the
    provider in use, else the provider's default. The Sarvam key makes one spoken word;
    the Wispr key transcribes half a second of silence."""
    from app import llm, stt, tts

    if body.key not in KEY_NAMES:
        raise HTTPException(422, f"Key must be one of {', '.join(KEY_NAMES)}.")
    with trying({body.key: body.value}):
        if not key(body.key):
            return AiTestOut(ok=False, provider=body.key, model=None,
                             error="No key to test. Paste one first.")
        started = time.monotonic()
        if body.key == "wispr":
            model, error = "Wispr Flow", stt.check("wispr")
        elif body.key in llm.PROVIDERS:
            p = llm.PROVIDERS[body.key]
            active = llm.active()
            model = llm.model_for(p, False) if active and active.name == p.name else p.fast
            error = llm.check(p, model)
        else:
            choice = tts.choice(body.key)
            assert choice  # the key is there
            model = choice.model
            error = tts.check(choice)
    return AiTestOut(ok=error is None, provider=body.key, model=model,
                     ms=round((time.monotonic() - started) * 1000), error=error)


@router.post("/voice/preview")
def preview_voice(body: VoicePreviewIn, _: str = Depends(require_admin)) -> Response:
    """Sannidhi saying a sample line in the voice given (not saved), to choose one by ear."""
    import httpx

    from app import llm, tts

    if body.provider not in VOICE_NAMES:
        raise HTTPException(422, f"Voice must be one of {', '.join(VOICE_NAMES)}.")
    with trying(body.keys):
        choice = tts.choice(body.provider, body.voice, body.model.strip())
        if not choice:
            raise HTTPException(409, f"Add a {tts.PROVIDERS[body.provider].key} key first.")
        try:
            audio = tts.synthesize(choice, tts.SAMPLE, False)
        except httpx.HTTPStatusError as e:
            raise HTTPException(502, llm._http_error(e)) from None
        except Exception as e:  # noqa: BLE001 - shown to the admin as is
            raise HTTPException(502, f"{type(e).__name__}: {e}"[:300]) from None
    return Response(audio.data, media_type=audio.mime)
