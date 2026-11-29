"""Choosing a provider and talking to the OpenAI-style ones, with the network faked."""

import json
from types import SimpleNamespace

import httpx
import pytest

from app import ai_setup, llm
from app.voice.live import NextLine


def _settings(**over):
    base = dict(llm_provider="", llm_model="", llm_summary_model="", anthropic_api_key="",
                openai_api_key="", gemini_api_key="", openrouter_api_key="")
    base.update(over)
    return SimpleNamespace(**base)


@pytest.fixture
def use(monkeypatch):
    """The AI setup as if .env said `over` (and nothing was saved from the admin page)."""
    def set_(**over):
        monkeypatch.setattr(ai_setup, "get_settings", lambda: _settings(**over))
        monkeypatch.setattr(ai_setup, "current", ai_setup._env)
    return set_


def test_no_key_means_demo_mode(use):
    use()
    assert llm.active() is None
    assert llm.ask_text("s", "p", timeout=1) is None


def test_provider_choice_and_models(use):
    use(gemini_api_key="g")
    p = llm.active()
    assert p.name == "gemini" and llm.model_for(p, smart=False) == "gemini-flash-latest"
    use(gemini_api_key="g", openai_api_key="o", llm_provider="openai", llm_model="gpt-x")
    p = llm.active()
    assert p.name == "openai" and llm.model_for(p, False) == "gpt-x"
    assert llm.model_for(p, True) == "gpt-x"  # summaries follow LLM_MODEL unless set
    use(openai_api_key="o", llm_provider="openai", llm_summary_model="gpt-big")
    assert llm.model_for(llm.active(), True) == "gpt-big"
    use(llm_provider="gemini", openai_api_key="o")  # chosen provider has no key: demo mode
    assert llm.active() is None


def _fake_http(monkeypatch, replies):
    """Each request gets the next reply: (status, content)."""
    seen = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append((str(request.url), json.loads(request.content), request.headers))
        status, content = replies.pop(0)
        if status != 200:
            return httpx.Response(status, json={"error": "nope"})
        return httpx.Response(200, json={"choices": [{"message": {"content": content}}]})

    real = httpx.Client
    monkeypatch.setattr(llm.httpx, "Client",
                        lambda **kw: real(transport=httpx.MockTransport(handler), **kw))
    return seen


def test_gemini_json_reply_is_parsed(use, monkeypatch):
    use(gemini_api_key="g")
    seen = _fake_http(monkeypatch, [(200, '```json\n{"reply": "नमस्ते", "end_call": false}\n```')])
    line = llm.ask_json("system", "prompt", NextLine, timeout=5)
    assert line == NextLine(reply="नमस्ते", end_call=False)
    url, body, headers = seen[0]
    assert url.startswith("https://generativelanguage.googleapis.com/v1beta/openai/")
    assert body["model"] == "gemini-flash-latest" and headers["authorization"] == "Bearer g"
    assert "JSON schema" in body["messages"][0]["content"]


def test_extras_are_dropped_when_a_model_rejects_them(use, monkeypatch):
    use(openrouter_api_key="r", llm_model="some/model")
    seen = _fake_http(monkeypatch, [(400, ""), (200, '{"reply": "hi", "end_call": true}')])
    assert llm.ask_json("s", "p", NextLine, timeout=5).end_call is True
    assert "response_format" in seen[0][1] and "response_format" not in seen[1][1]


def test_bad_replies_and_errors_give_none(use, monkeypatch):
    use(openai_api_key="o")
    _fake_http(monkeypatch, [(200, "sorry, no json here"), (500, ""), (200, '{"reply": 3}')])
    assert llm.ask_json("s", "p", NextLine, timeout=5) is None
    assert llm.ask_json("s", "p", NextLine, timeout=5) is None
    assert llm.ask_json("s", "p", NextLine, timeout=5) is None
