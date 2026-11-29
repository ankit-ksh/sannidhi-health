"""The AI setup: which provider and models to use, and their API keys.

It comes from two places. The .env file (or the host's secret settings) is the base, and
the admin page can override any part of it. Keys saved from the admin page are encrypted
with a key made from ADMIN_TOKEN, and are never sent back in full: only a short hint.

The admin endpoints are off unless ADMIN_TOKEN is set on the server. The token lives only
in the server's environment; the admin page asks for it and sends it with each request.
"""

import base64
import hashlib
import hmac
import json
import logging
import time
from dataclasses import dataclass, field
from datetime import UTC, datetime

from cryptography.fernet import Fernet, InvalidToken
from fastapi import APIRouter, Depends, Header, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import SessionLocal, get_db
from app.models import AiSetup

log = logging.getLogger("sannidhi.ai_setup")

PROVIDER_NAMES = ("anthropic", "openai", "gemini", "openrouter")
MIN_TOKEN = 16  # shorter tokens are too easy to guess; the admin page stays off
CACHE_SECONDS = 30


@dataclass(frozen=True)
class AiConfig:
    """What the AI layer uses: the .env values with any admin overrides on top."""

    provider: str = ""  # empty = the first provider with a key
    model: str = ""
    summary_model: str = ""
    keys: dict[str, str] = field(default_factory=dict)
    # Where each key came from, for the admin page: "admin" | "env"
    key_source: dict[str, str] = field(default_factory=dict)


# ---------- reading the setup ----------

def _env() -> AiConfig:
    s = get_settings()
    keys = {"anthropic": s.anthropic_api_key, "openai": s.openai_api_key,
            "gemini": s.gemini_api_key, "openrouter": s.openrouter_api_key}
    keys = {k: v for k, v in keys.items() if v}
    return AiConfig(provider=s.llm_provider.strip().lower(), model=s.llm_model,
                    summary_model=s.llm_summary_model, keys=keys,
                    key_source={k: "env" for k in keys})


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
                    summary_model=row.summary_model or base.summary_model, keys=keys,
                    key_source=source)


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


class AiSetupOut(BaseModel):
    # What the admin page has saved ("" = use .env or the provider's default)
    provider: str
    model: str
    summary_model: str
    keys: dict[str, KeyState]
    # What is in use now
    live: bool
    active_provider: str | None
    active_model: str | None
    active_summary_model: str | None
    providers: list[ProviderInfo]
    saved_at: datetime | None


class AiSetupIn(BaseModel):
    provider: str | None = None
    model: str | None = None
    summary_model: str | None = None
    # A new key replaces the saved one; "" removes the saved one; leave out to keep it.
    keys: dict[str, str] = {}


class AiTestOut(BaseModel):
    ok: bool
    provider: str | None
    model: str | None
    ms: int | None = None
    error: str | None = None


def _out(row: AiSetup | None) -> AiSetupOut:
    from app import llm

    config = current()
    p = llm.active()
    return AiSetupOut(
        provider=row.provider if row else "",
        model=row.model if row else "",
        summary_model=row.summary_model if row else "",
        keys={
            name: KeyState(set=True, hint=f"…{config.keys[name][-4:]}",
                           source=config.key_source.get(name))
            if config.keys.get(name) else KeyState(set=False)
            for name in PROVIDER_NAMES
        },
        live=p is not None,
        active_provider=p.name if p else None,
        active_model=llm.model_for(p, False) if p else None,
        active_summary_model=llm.model_for(p, True) if p else None,
        providers=[ProviderInfo(name=v.name, fast=v.fast, smart=v.smart)
                   for v in llm.PROVIDERS.values()],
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
    unknown = set(body.keys) - set(PROVIDER_NAMES)
    if unknown:
        raise HTTPException(422, f"Unknown provider key: {', '.join(sorted(unknown))}.")
    row = db.get(AiSetup, 1) or AiSetup(id=1)
    if body.provider is not None:
        row.provider = body.provider.strip().lower()
    if body.model is not None:
        row.model = body.model.strip()
    if body.summary_model is not None:
        row.summary_model = body.summary_model.strip()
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
def test_setup(_: str = Depends(require_admin)) -> AiTestOut:
    """One tiny request to the model in use, to check the key and the model name."""
    from app import llm

    p = llm.active()
    if not p:
        return AiTestOut(ok=False, provider=None, model=None,
                         error="No provider has a key, so the app runs in demo mode.")
    started = time.monotonic()
    error = llm.check(p)
    return AiTestOut(ok=error is None, provider=p.name, model=llm.model_for(p, False),
                     ms=round((time.monotonic() - started) * 1000), error=error)
