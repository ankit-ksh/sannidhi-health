"""The admin page for the AI setup: off by default, token-protected, keys kept encrypted."""

from types import SimpleNamespace

import pytest

from app import ai_setup, llm, stt, tts
from app.db import SessionLocal
from app.models import AiSetup

TOKEN = "a-long-enough-admin-token-123"


def _settings(**over):
    base = dict(llm_provider="", llm_model="", llm_summary_model="", anthropic_api_key="",
                openai_api_key="", gemini_api_key="", openrouter_api_key="", admin_token="")
    base.update(over)
    return SimpleNamespace(**base)


@pytest.fixture
def env(monkeypatch):
    """Set what the server's .env says; saved setup and failed tries are cleared after."""
    def set_(**over):
        monkeypatch.setattr(ai_setup, "get_settings", lambda: _settings(**over))
        ai_setup.forget()
    yield set_
    with SessionLocal() as db:
        row = db.get(AiSetup, 1)
        if row:
            db.delete(row)
            db.commit()
    ai_setup.forget()
    ai_setup._failures.clear()


def admin(token: str = TOKEN) -> dict[str, str]:
    return {"X-Admin-Token": token}


def test_off_without_a_token(client, env):
    env()
    assert client.get("/api/admin/ai", headers=admin()).status_code == 404


def test_short_token_keeps_it_off(client, env):
    env(admin_token="short")
    assert client.get("/api/admin/ai", headers=admin("short")).status_code == 503


def test_wrong_token_is_refused_and_tries_are_limited(client, env):
    env(admin_token=TOKEN)
    for _ in range(5):
        assert client.get("/api/admin/ai", headers=admin("nope")).status_code == 401
    # Even the right token waits after five wrong ones in a row.
    assert client.get("/api/admin/ai", headers=admin()).status_code == 429


def test_save_a_key_and_go_live(client, env):
    env(admin_token=TOKEN)
    start = client.get("/api/admin/ai", headers=admin()).json()
    assert start["live"] is False and start["keys"]["openrouter"] == {"set": False,
                                                                     "hint": None,
                                                                     "source": None}
    saved = client.put("/api/admin/ai", headers=admin(), json={
        "provider": "openrouter", "model": "some/model",
        "keys": {"openrouter": "sk-or-secret-9876"},
    }).json()
    assert saved["live"] is True and saved["active_provider"] == "openrouter"
    assert saved["active_model"] == "some/model"
    assert saved["keys"]["openrouter"] == {"set": True, "hint": "…9876", "source": "admin"}
    assert "sk-or-secret" not in str(saved)  # never sent back in full
    assert client.get("/api/health").json()["mode"] == "live"
    with SessionLocal() as db:
        stored = db.get(AiSetup, 1).keys_encrypted
    assert stored and "sk-or-secret" not in stored  # encrypted in the database

    # An empty value removes the saved key: back to demo mode.
    cleared = client.put("/api/admin/ai", headers=admin(),
                         json={"keys": {"openrouter": ""}}).json()
    assert cleared["live"] is False and cleared["keys"]["openrouter"]["set"] is False


def test_env_is_the_base_and_admin_overrides_it(client, env):
    env(admin_token=TOKEN, openai_api_key="sk-env-1111")
    out = client.get("/api/admin/ai", headers=admin()).json()
    assert out["active_provider"] == "openai"
    assert out["keys"]["openai"] == {"set": True, "hint": "…1111", "source": "env"}
    out = client.put("/api/admin/ai", headers=admin(), json={
        "provider": "gemini", "keys": {"gemini": "g-key-2222"}}).json()
    assert out["active_provider"] == "gemini"
    assert out["keys"]["openai"]["source"] == "env"  # still there as a fallback


def test_a_new_token_cannot_read_old_keys(client, env):
    env(admin_token=TOKEN)
    client.put("/api/admin/ai", headers=admin(), json={"keys": {"openai": "sk-old-3333"}})
    env(admin_token="another-long-admin-token-456")
    out = client.get("/api/admin/ai", headers=admin("another-long-admin-token-456")).json()
    assert out["live"] is False and out["keys"]["openai"]["set"] is False


def test_bad_input_is_refused(client, env):
    env(admin_token=TOKEN)
    assert client.put("/api/admin/ai", headers=admin(),
                      json={"provider": "nope"}).status_code == 422
    assert client.put("/api/admin/ai", headers=admin(),
                      json={"keys": {"nope": "x"}}).status_code == 422


def test_each_key_is_tested_on_its_own(client, env, monkeypatch):
    env(admin_token=TOKEN)
    out = client.post("/api/admin/ai/test", headers=admin(), json={"key": "openai"}).json()
    assert out["ok"] is False and "Paste one first" in out["error"]
    seen = []
    monkeypatch.setattr(llm, "check", lambda p, model=None: seen.append(
        (p.name, model, ai_setup.key(p.name))))
    # A typed key is tried without saving it; the model is that provider's default.
    out = client.post("/api/admin/ai/test", headers=admin(),
                      json={"key": "gemini", "value": "g-typed-1"}).json()
    assert out == {**out, "ok": True, "provider": "gemini", "error": None}
    assert seen == [("gemini", "gemini-flash-lite-latest", "g-typed-1")]
    assert ai_setup.key("gemini") == ""  # not kept after the test
    client.put("/api/admin/ai", headers=admin(), json={"keys": {"openai": "sk-x-4444"}})
    monkeypatch.setattr(llm, "check", lambda p, model=None: "401: Invalid API key")
    out = client.post("/api/admin/ai/test", headers=admin(), json={"key": "openai"}).json()
    assert out["ok"] is False and out["error"] == "401: Invalid API key"
    # The Sarvam key makes one spoken word.
    monkeypatch.setattr(tts, "check", lambda ch: None if ch.provider.name == "sarvam" else "x")
    out = client.post("/api/admin/ai/test", headers=admin(),
                      json={"key": "sarvam", "value": "sv-1"}).json()
    assert out["ok"] is True and out["model"] == "bulbul:v3"
    monkeypatch.setattr(stt, "check", lambda name: None)
    out = client.post("/api/admin/ai/test", headers=admin(),
                      json={"key": "wispr", "value": "w-1"}).json()
    assert out["ok"] is True and out["model"] == "Wispr Flow"
    assert client.post("/api/admin/ai/test", headers=admin(),
                       json={"key": "nope"}).status_code == 422


def test_voice_choice(client, env, monkeypatch):
    env(admin_token=TOKEN)
    out = client.get("/api/admin/ai", headers=admin()).json()
    assert out["active_voice_provider"] is None  # the device's own voice
    assert {p["name"] for p in out["voice_providers"]} == {"openai", "gemini", "sarvam"}
    # Chosen without a key: still the device's voice.
    out = client.put("/api/admin/ai", headers=admin(),
                     json={"voice_provider": "sarvam", "voice": "ritu"}).json()
    assert out["voice_provider"] == "sarvam" and out["active_voice_provider"] is None
    out = client.put("/api/admin/ai", headers=admin(), json={"keys": {"sarvam": "sv-2"}}).json()
    assert out["active_voice_provider"] == "sarvam" and out["active_voice"] == "ritu"
    assert client.get("/api/health").json()["voice"] == "ritu"
    # An unknown character falls back to the provider's default.
    out = client.put("/api/admin/ai", headers=admin(), json={"voice": "nobody"}).json()
    assert out["active_voice"] == "priya"
    assert client.put("/api/admin/ai", headers=admin(),
                      json={"voice_provider": "nope"}).status_code == 422


def test_voice_preview(client, env, monkeypatch):
    env(admin_token=TOKEN)
    body = {"provider": "openai", "voice": "cedar"}
    assert client.post("/api/admin/ai/voice/preview", headers=admin(),
                       json=body).status_code == 409  # no key yet
    heard = []
    monkeypatch.setattr(tts, "synthesize", lambda ch, text, slow: heard.append(
        (ch.voice, ai_setup.key("openai"))) or tts.Audio(b"ID3fake", "audio/mpeg"))
    res = client.post("/api/admin/ai/voice/preview", headers=admin(),
                      json={**body, "keys": {"openai": "sk-typed"}})
    assert res.status_code == 200 and res.content == b"ID3fake"
    assert res.headers["content-type"] == "audio/mpeg" and heard == [("cedar", "sk-typed")]
