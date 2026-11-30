"""The member's answers as text, with the network faked."""

import base64

import httpx
import pytest

from app import ai_setup, calls, stt
from tests.conftest import as_user
from tests.test_ai_setup import _settings

WAV = b"RIFF....WAVEfmt "


@pytest.fixture
def use(monkeypatch):
    def set_(**over):
        monkeypatch.setattr(ai_setup, "get_settings", lambda: _settings(**over))
        monkeypatch.setattr(ai_setup, "current", ai_setup._env)
    return set_


def _fake_http(monkeypatch, reply):
    seen = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return reply

    real = httpx.Client
    monkeypatch.setattr(stt.httpx, "Client",
                        lambda **kw: real(transport=httpx.MockTransport(handler), **kw))
    return seen


def test_no_key_means_the_devices_recogniser(use):
    use()
    assert stt.active() is None and stt.transcribe(WAV) is None


def test_sarvam_first(use, monkeypatch):
    use(openai_api_key="o", sarvam_api_key="sv")
    seen = _fake_http(monkeypatch, httpx.Response(200, json={"transcript": " ठीक हूँ "}))
    assert stt.transcribe(WAV) == "ठीक हूँ"
    req = seen[0]
    assert str(req.url) == "https://api.sarvam.ai/speech-to-text"
    assert req.headers["api-subscription-key"] == "sv"
    body = req.content
    assert b'name="model"' in body and b"saaras:v4" in body and b"hi-IN" in body


def test_openai_before_gemini(use, monkeypatch):
    use(openai_api_key="o", gemini_api_key="g")
    seen = _fake_http(monkeypatch, httpx.Response(200, json={"text": "नमस्ते"}))
    assert stt.transcribe(WAV) == "नमस्ते"
    assert str(seen[0].url).endswith("/v1/audio/transcriptions")


def test_gemini(use, monkeypatch):
    use(gemini_api_key="g")
    seen = _fake_http(monkeypatch, httpx.Response(
        200, json={"choices": [{"message": {"content": "हाँ"}}]}))
    assert stt.transcribe(WAV) == "हाँ"
    assert b"input_audio" in seen[0].content


def test_failure_gives_none(use, monkeypatch):
    use(sarvam_api_key="sv")
    _fake_http(monkeypatch, httpx.Response(503, json={"error": {"message": "busy"}}))
    assert stt.transcribe(WAV) is None


def test_the_hear_endpoint(client, monkeypatch):
    monkeypatch.setattr(calls.stt, "active", lambda: stt.HEARERS[0])
    start = client.post("/api/calls/start", headers=as_user("ravi"),
                        json={"member_id": "ravi"}).json()
    assert start["hears"] is True
    cid = start["call_id"]
    seen = []
    monkeypatch.setattr(calls.stt, "transcribe",
                        lambda wav, ctx=None: seen.append(ctx) or "ठीक हूँ")
    res = client.post(f"/api/calls/{cid}/hear", headers=as_user("ravi"),
                      files={"audio": ("a.wav", WAV, "audio/wav")})
    assert res.status_code == 200 and res.json() == {"text": "ठीक हूँ"}
    # The transcriber gets the call so far and the names that may come up.
    assert seen[0].call_id == cid and "सन्निधि" in seen[0].names
    assert seen[0].turns[-1]["who"] == "sannidhi"
    monkeypatch.setattr(calls.stt, "transcribe", lambda wav, ctx=None: None)
    assert client.post(f"/api/calls/{cid}/hear", headers=as_user("ravi"),
                       files={"audio": ("a.wav", WAV, "audio/wav")}).status_code == 502
    assert client.post(f"/api/calls/{cid}/hear", headers=as_user("arjun"),
                       files={"audio": ("a.wav", WAV, "audio/wav")}).status_code == 404


def test_an_unclear_answer_is_asked_again(client):
    start = client.post("/api/calls/start", headers=as_user("ravi"),
                        json={"member_id": "ravi"}).json()
    turn = client.post(f"/api/calls/{start['call_id']}/turn", headers=as_user("ravi"),
                       json={"event": "unclear"}).json()
    assert turn["done"] is False and turn["reply"]["text"] == calls.UNCLEAR["hi"].text


def test_wispr_first_with_the_call_as_context(use, monkeypatch):
    use(wispr_api_key="w", sarvam_api_key="sv")
    seen = _fake_http(monkeypatch, httpx.Response(200, json={
        "id": "x", "text": "हाँ, दवाई ले ली", "detected_language": "hi"}))
    ctx = stt.Context(call_id="c1", names=["रवि"], turns=[
        {"who": "sannidhi", "text": "दवाई ली?"}])
    assert stt.transcribe(WAV, ctx) == "हाँ, दवाई ले ली"
    req = seen[0]
    assert str(req.url) == stt.WISPR_URL and req.headers["authorization"] == "Bearer w"
    import json
    body = json.loads(req.content)
    assert base64.b64decode(body["audio"]) == WAV and body["language"] == ["hi", "en"]
    assert body["context"]["dictionary_context"] == ["रवि"]
    assert body["context"]["conversation"]["messages"] == [
        {"role": "assistant", "content": "दवाई ली?"}]


def test_a_failing_provider_hands_over_to_the_next(use, monkeypatch):
    use(wispr_api_key="w", sarvam_api_key="sv")
    def handler(request):
        if "wisprflow" in str(request.url):
            return httpx.Response(500, json={"detail": "down"})
        return httpx.Response(200, json={"transcript": "ठीक"})
    real = httpx.Client
    monkeypatch.setattr(stt.httpx, "Client",
                        lambda **kw: real(transport=httpx.MockTransport(handler), **kw))
    assert stt.transcribe(WAV) == "ठीक"


def test_silence_wav_is_valid():
    import io
    import wave
    with wave.open(io.BytesIO(stt.silence_wav(0.5))) as w:
        assert w.getframerate() == 16000 and w.getnframes() == 8000
