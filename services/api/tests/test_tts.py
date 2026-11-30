"""Sannidhi's voice: each provider's request and answer, with the network faked."""

import base64
import json

import httpx
import pytest

from app import ai_setup, calls, tts
from tests.conftest import as_user
from tests.test_ai_setup import _settings


@pytest.fixture
def use(monkeypatch):
    """The setup as if .env said `over` (nothing saved from the admin page)."""
    def set_(**over):
        monkeypatch.setattr(ai_setup, "get_settings", lambda: _settings(**over))
        monkeypatch.setattr(ai_setup, "current", ai_setup._env)
    return set_


def _fake_http(monkeypatch, reply):
    seen = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append((str(request.url), json.loads(request.content), request.headers))
        return reply

    real = httpx.Client
    monkeypatch.setattr(tts.httpx, "Client",
                        lambda **kw: real(transport=httpx.MockTransport(handler), **kw))
    return seen


def test_no_voice_chosen_means_the_devices_own(use):
    use(openai_api_key="o")
    assert tts.choice() is None and tts.speak("नमस्ते") is None
    use(voice_provider="sarvam")  # chosen, but no Sarvam key
    assert tts.choice() is None


def test_sarvam(use, monkeypatch):
    use(voice_provider="sarvam", voice_name="ritu", sarvam_api_key="sv")
    mp3 = b"ID3-sarvam"
    seen = _fake_http(monkeypatch, httpx.Response(
        200, json={"request_id": "r", "audios": [base64.b64encode(mp3).decode()]}))
    audio = tts.speak("नमस्ते", slow=True)
    assert audio == tts.Audio(mp3, "audio/mpeg")
    url, body, headers = seen[0]
    assert url == "https://api.sarvam.ai/text-to-speech" and headers["api-subscription-key"] == "sv"
    assert body == {**body, "text": "नमस्ते", "language_code": "hi-IN", "speaker": "ritu",
                    "model": "bulbul:v3", "pace": 0.85}


def test_openai(use, monkeypatch):
    use(voice_provider="openai", openai_api_key="o")
    seen = _fake_http(monkeypatch, httpx.Response(200, content=b"ID3-openai"))
    assert tts.speak("नमस्ते").data == b"ID3-openai"
    url, body, headers = seen[0]
    assert url == "https://api.openai.com/v1/audio/speech"
    assert headers["authorization"] == "Bearer o"
    assert body["voice"] == "marin" and body["model"] == "gpt-4o-mini-tts"
    assert "Hindi" in body["instructions"]


def test_gemini(use, monkeypatch):
    use(voice_provider="gemini", voice_name="Kore", gemini_api_key="g")
    wav = b"RIFF-gemini"
    seen = _fake_http(monkeypatch, httpx.Response(200, json={"steps": [
        {"type": "user_input", "content": []},
        {"type": "model_output", "content": [
            {"type": "audio", "data": base64.b64encode(wav).decode(), "mime_type": "audio/wav"}]},
    ]}))
    assert tts.speak("नमस्ते") == tts.Audio(wav, "audio/wav")
    url, body, headers = seen[0]
    assert url.endswith("/v1beta/interactions") and headers["x-goog-api-key"] == "g"
    assert body["generation_config"] == {"speech_config": [{"voice": "Kore"}]}


def test_a_failure_falls_back(use, monkeypatch):
    use(voice_provider="sarvam", sarvam_api_key="sv")
    _fake_http(monkeypatch, httpx.Response(403, json={"error": {"message": "bad key"}}))
    assert tts.speak("नमस्ते") is None
    assert tts.check(tts.choice()) == "403: bad key"


def test_a_call_offers_each_line_as_audio(client, monkeypatch):
    monkeypatch.setattr(calls.tts, "choice", lambda *a, **k: object())
    made = []
    monkeypatch.setattr(calls.tts, "speak", lambda text, slow=False, **k: made.append(text)
                        or tts.Audio(b"ID3", "audio/mpeg"))
    start = client.post("/api/calls/start", headers=as_user("ravi"),
                        json={"member_id": "ravi"}).json()
    assert start["reply"]["voice"] == 0
    cid = start["call_id"]
    res = client.get(f"/api/calls/{cid}/voice/0", headers=as_user("ravi"))
    assert res.status_code == 200 and res.content == b"ID3"
    client.get(f"/api/calls/{cid}/voice/0", headers=as_user("ravi"))
    assert made == [start["reply"]["text"]]  # made once, then kept
    assert client.get(f"/api/calls/{cid}/voice/5", headers=as_user("ravi")).status_code == 404
    assert client.get(f"/api/calls/{cid}/voice/0", headers=as_user("arjun")).status_code == 404
    # The provider failed: 404, and the app uses the device's voice.
    monkeypatch.setattr(calls.tts, "speak", lambda text, slow=False, **k: None)
    turn = client.post(f"/api/calls/{cid}/turn", headers=as_user("ravi"),
                       json={"text": "ठीक हूँ"}).json()
    assert client.get(f"/api/calls/{cid}/voice/{turn['reply']['voice']}",
                      headers=as_user("ravi")).status_code == 404


def test_no_voice_means_no_audio_line(client):
    start = client.post("/api/calls/start", headers=as_user("ravi"),
                        json={"member_id": "ravi"}).json()
    assert start["reply"]["voice"] is None
