"""One way to ask a language model, whichever provider is configured.

Providers: Anthropic (its own SDK) and three that speak the OpenAI chat format: OpenAI,
Google Gemini (its OpenAI-compatible endpoint) and OpenRouter. Pick one with LLM_PROVIDER,
or leave it empty to use the first one with a key. LLM_MODEL picks the model for calls
(fast), LLM_SUMMARY_MODEL the one for longer summaries; each provider has defaults.
The admin page can override any of these (app.ai_setup); .env is the base.

Every function returns None on any failure, so callers fall back to the rule-based path.
"""

import json
import logging
import re
import time
from dataclasses import dataclass

import httpx
from pydantic import BaseModel, ValidationError

from app import ai_setup

log = logging.getLogger("sannidhi.llm")



@dataclass(frozen=True)
class Provider:
    name: str
    base_url: str | None  # None: Anthropic SDK
    fast: str  # live call turns and call notes
    smart: str  # summaries over weeks of calls


PROVIDERS: dict[str, Provider] = {
    "anthropic": Provider("anthropic", None, "claude-haiku-5-5", "claude-opus-5-5"),
    "openai": Provider("openai", "https://api.openai.com/v1", "gpt-5-mini", "gpt-5"),
    # Google's rolling aliases, so the defaults keep working as models are renamed.
    "gemini": Provider("gemini", "https://generativelanguage.googleapis.com/v1beta/openai",
                       "gemini-flash-lite-latest", "gemini-flash-lite-latest"),
    "openrouter": Provider("openrouter", "https://openrouter.ai/api/v1",
                           "openai/gpt-5-mini", "openai/gpt-5-mini"),
}


def _key(name: str) -> str:
    return ai_setup.key(name)


def active() -> Provider | None:
    """The provider in use, or None for demo mode (no key)."""
    wanted = ai_setup.current().provider
    if wanted:
        p = PROVIDERS.get(wanted)
        return p if p and _key(p.name) else None
    return next((p for p in PROVIDERS.values() if _key(p.name)), None)


def live() -> bool:
    """A model is set up (live mode); otherwise the app runs in demo mode."""
    return active() is not None


def model_for(p: Provider, smart: bool, model: str | None = None) -> str:
    if model:
        return model
    c = ai_setup.current()
    if smart and c.summary_model:
        return c.summary_model
    return c.model or (p.smart if smart else p.fast)


def describe() -> dict[str, str | None]:
    """For the health check: which provider and models are live."""
    p = active()
    if not p:
        return {"provider": None, "model": None}
    return {"provider": p.name, "model": model_for(p, False),
            "summary_model": model_for(p, True)}


# ---------- asking ----------

def ask_json[T: BaseModel](system: str, prompt: str, schema: type[T], *, timeout: float,
             smart: bool = False) -> T | None:
    """A reply that fits `schema`, or None."""
    p = active()
    if not p:
        return None
    try:
        if p.base_url is None:
            return _anthropic_json(p, system, prompt, schema, timeout, smart)
        text = _chat(p, system + _json_rule(schema), prompt, timeout, smart, json_mode=True)
        return _parse(text, schema) if text else None
    except Exception as e:  # noqa: BLE001 - any provider failure means "use the fallback"
        log.warning("%s json request failed: %s", p.name, e)
        return None


def ask_text(system: str, prompt: str, *, timeout: float, smart: bool = False) -> str | None:
    """A plain text reply, or None."""
    p = active()
    if not p:
        return None
    try:
        return _text(p, system, prompt, timeout, smart)
    except Exception as e:  # noqa: BLE001
        log.warning("%s text request failed: %s", p.name, e)
        return None


def _text(p: Provider, system: str, prompt: str, timeout: float, smart: bool,
          model: str | None = None) -> str | None:
    if p.base_url is None:
        return _anthropic_text(p, system, prompt, timeout, smart, model)
    return _chat(p, system, prompt, timeout, smart, json_mode=False, model=model)


def check(p: Provider, model: str | None = None) -> str | None:
    """One tiny request to `p`: None when it answered, else what went wrong."""
    try:
        reply = _text(p, "Reply with the single word OK.", "Are you there?", 20.0, False,
                      model)
    except httpx.HTTPStatusError as e:
        return _http_error(e)
    except Exception as e:  # noqa: BLE001 - shown to the admin as is
        return f"{type(e).__name__}: {e}"[:300]
    return None if reply else "The model answered with nothing."


def _http_error(e: httpx.HTTPStatusError) -> str:
    """The provider's own message (e.g. "invalid API key"), never the request headers.

    Shapes differ: {"error": {"message": ...}} (OpenAI, Sarvam), a list of those (Gemini's
    OpenAI-compatible endpoint), or plain text. Never raises."""
    try:
        body = e.response.json()
    except ValueError:
        body = e.response.text
    if isinstance(body, list) and body:
        body = body[0]
    err = body.get("error", body) if isinstance(body, dict) else body
    message = err.get("message") if isinstance(err, dict) else None
    status = e.response.status_code
    if status == 503 and not message:
        message = "The provider is busy right now. Try again in a minute."
    return f"{status}: {message or str(err)}"[:300]


# ---------- Anthropic ----------

def _anthropic(timeout: float):
    import anthropic

    return anthropic.Anthropic(api_key=_key("anthropic"), timeout=timeout, max_retries=1)


def _anthropic_json[T: BaseModel](p: Provider, system: str, prompt: str, schema: type[T],
                                  timeout: float, smart: bool) -> T | None:
    response = _anthropic(timeout).messages.parse(
        model=model_for(p, smart),
        max_tokens=4000,
        output_config={"effort": "low"},
        system=system,
        messages=[{"role": "user", "content": prompt}],
        output_format=schema,
    )
    if response.stop_reason == "refusal":
        return None
    return response.parsed_output


def _anthropic_text(p: Provider, system: str, prompt: str, timeout: float,
                    smart: bool, model: str | None = None) -> str | None:
    response = _anthropic(timeout).messages.create(
        model=model_for(p, smart, model),
        max_tokens=4000,
        output_config={"effort": "low"},
        system=system,
        messages=[{"role": "user", "content": prompt}],
    )
    if response.stop_reason == "refusal":
        return None
    return "".join(b.text for b in response.content if b.type == "text").strip() or None


# ---------- OpenAI-style chat (OpenAI, Gemini, OpenRouter) ----------

def _json_rule(schema: type[BaseModel]) -> str:
    return ("\n\nReply with only a JSON object, no other text, matching this JSON schema:\n"
            + json.dumps(schema.model_json_schema()))


def _chat(p: Provider, system: str, prompt: str, timeout: float, smart: bool,
          json_mode: bool, model: str | None = None) -> str | None:
    body: dict = {
        "model": model_for(p, smart, model),
        "messages": [{"role": "system", "content": system},
                     {"role": "user", "content": prompt}],
    }
    if p.name in ("openai", "gemini"):
        body["reasoning_effort"] = "low"  # short replies; keeps a live call quick
    if json_mode:
        body["response_format"] = {"type": "json_object"}
    headers = {"Authorization": f"Bearer {_key(p.name)}"}
    if p.name == "openrouter":
        headers["X-Title"] = "Sannidhi"
    with httpx.Client(timeout=timeout) as http:
        res = http.post(f"{p.base_url}/chat/completions", json=body, headers=headers)
        if res.status_code == 503:
            # "Busy" (Gemini says this often under load): one more try after a moment.
            time.sleep(1.5)
            res = http.post(f"{p.base_url}/chat/completions", json=body, headers=headers)
        if res.status_code == 400 and ("response_format" in body or "reasoning_effort" in body):
            # Some models reject one of the extras; the JSON rule in the prompt still holds.
            body.pop("response_format", None)
            body.pop("reasoning_effort", None)
            res = http.post(f"{p.base_url}/chat/completions", json=body, headers=headers)
        res.raise_for_status()
    content = res.json()["choices"][0]["message"].get("content") or ""
    return content.strip() or None


def _parse[T: BaseModel](text: str, schema: type[T]) -> T | None:
    match = re.search(r"\{.*\}", text, re.S)  # tolerate ```json fences or a stray sentence
    if not match:
        return None
    try:
        return schema.model_validate_json(match.group(0))
    except ValidationError as e:
        log.warning("reply did not fit %s: %s", schema.__name__, e)
        return None
