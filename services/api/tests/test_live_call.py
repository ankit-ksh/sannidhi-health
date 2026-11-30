"""The live call path, with Claude replaced by a stand-in (no key or network in tests)."""

from types import SimpleNamespace

import pytest
from sqlalchemy import delete, func, select

from app import calls
from app.db import SessionLocal
from app.models import Alert, Call
from app.voice import live
from tests.conftest import as_user


@pytest.fixture
def claude(monkeypatch):
    """Switch calls to live mode and script what "Claude" says. Calls and alerts made in
    a test are removed afterwards, so other tests see the seeded history unchanged."""
    state = SimpleNamespace(lines=[], notes=None, asked=[])
    with SessionLocal() as db:
        last_call = db.scalar(select(func.max(Call.id))) or 0
        last_alert = db.scalar(select(func.max(Alert.id))) or 0
    monkeypatch.setattr(calls.llm, "live", lambda: True)

    def next_line(ctx, turns, cue=""):
        state.asked.append((ctx, list(turns), cue))
        return state.lines.pop(0) if state.lines else None

    monkeypatch.setattr(live, "next_line", next_line)
    monkeypatch.setattr(live, "call_notes", lambda name, turns: state.notes)
    yield state
    with SessionLocal() as db:
        db.execute(delete(Alert).where(Alert.id > last_alert))
        db.execute(delete(Call).where(Call.id > last_call))
        db.commit()


def _start(client, member_id, user):
    res = client.post("/api/calls/start", headers=as_user(user), json={"member_id": member_id})
    assert res.status_code == 200, res.text
    return res.json()


def _say(client, cid, user, text):
    res = client.post(f"/api/calls/{cid}/turn", headers=as_user(user), json={"text": text})
    assert res.status_code == 200, res.text
    return res.json()


def _finish(client, cid, user):
    res = client.post(f"/api/calls/{cid}/finish", headers=as_user(user), data={"duration_s": "80"})
    assert res.status_code == 200, res.text
    return res.json()


def _notes(**over):
    base = dict(sleep_hours=6.0, meds_taken=True, mood=7, anxiety=False, risk=False,
                concerns=[], summary_en="Slept six hours, took medicines, mood 7.",
                summary_hi="छह घंटे सोए, दवाई ली, मूड 7।", key_quote="बेटी आई थी")
    base.update(over)
    return live.CallNotes(**base)


def test_live_call_speaks_claudes_lines_and_saves_its_notes(client, claude):
    claude.lines = [live.NextLine(reply="अच्छा लगा सुनकर। नींद कैसी आई?", end_call=False),
                    live.NextLine(reply="ठीक है। अपना ख्याल रखिए, नमस्ते।", end_call=True)]
    claude.notes = _notes()
    start = _start(client, "ravi", "ravi")
    assert "आपने फ़ोन किया" in start["reply"]["text"]  # the member rang Sannidhi
    turn = _say(client, start["call_id"], "ravi", "हाँ ठीक हूँ, कल बेटी आई थी")
    assert turn["reply"]["text"] == "अच्छा लगा सुनकर। नींद कैसी आई?" and not turn["done"]
    ctx, turns, _ = claude.asked[0]
    assert ctx.member_called and turns[-1] == {"who": "member", "text": "हाँ ठीक हूँ, कल बेटी आई थी"}
    turn = _say(client, start["call_id"], "ravi", "छह घंटे")
    assert turn["done"]
    out = _finish(client, start["call_id"], "ravi")
    assert out["summary"] == "Slept six hours, took medicines, mood 7."
    saved = client.get("/api/members/ravi/calls", headers=as_user("dr-meera")).json()["items"][0]
    assert saved["mood"] == 7 and saved["sleep_hours"] == 6.0


def test_script_takes_over_when_claude_fails(client, claude):
    claude.lines = []  # every call to Claude "fails"
    start = _start(client, "kamla", "kamla")
    # Sannidhi calls as herself, never on someone's behalf.
    assert "मैं सन्निधि" in start["reply"]["text"]
    assert "की तरफ़ से" not in start["reply"]["text"]
    turn = _say(client, start["call_id"], "kamla", "haan")
    assert turn["reply"]["text"].endswith("कितने घंटे सोए?")  # the script's next question
    asked = len(claude.asked)
    _say(client, start["call_id"], "kamla", "saat ghante")
    assert len(claude.asked) == asked  # once it fails, the call stays on the script


def test_risk_gets_the_fixed_safety_line_and_an_alert(client, claude):
    claude.lines = [live.NextLine(reply="CLAUDE SHOULD NOT SPEAK HERE", end_call=False)] * 5
    claude.notes = _notes(risk=False, mood=5)  # Claude missing the risk must not clear it
    start = _start(client, "ravi", "ravi")
    turn = _say(client, start["call_id"], "ravi", "अब जीने का मन नहीं करता")
    assert "फ़िक्र" in turn["reply"]["text"] and "CLAUDE" not in turn["reply"]["text"]
    turn = _say(client, start["call_id"], "ravi", "बस अकेला लगता है")
    assert "14416" in turn["reply"]["text"]  # Tele-MANAS, then a gentle close
    out = _finish(client, start["call_id"], "ravi")
    assert out["status"] == "red"
    alerts = client.get("/api/alerts", headers=as_user("dr-meera")).json()["items"]
    assert alerts[0]["level"] == "red"


def test_a_long_live_call_wraps_up(client, claude, monkeypatch):
    monkeypatch.setattr(calls, "MAX_LIVE_TURNS", 2)
    claude.lines = [live.NextLine(reply="और बताइए?", end_call=False)]
    start = _start(client, "ravi", "ravi")
    assert not _say(client, start["call_id"], "ravi", "ठीक हूँ")["done"]
    # The model says the goodbye, in the call's language, and the call ends either way.
    claude.lines = [live.NextLine(reply="अच्छा लगा बात करके, फिर मिलेंगे।", end_call=False)]
    last = _say(client, start["call_id"], "ravi", "सब ठीक है")
    assert last["done"] and last["reply"]["text"] == "अच्छा लगा बात करके, फिर मिलेंगे।"
    assert "goodbye" in claude.asked[-1][2]


def test_with_no_model_line_the_fixed_goodbye_is_used(client, claude, monkeypatch):
    monkeypatch.setattr(calls, "MAX_LIVE_TURNS", 2)
    claude.lines = [live.NextLine(reply="और बताइए?", end_call=False)]
    start = _start(client, "ravi", "ravi")
    _say(client, start["call_id"], "ravi", "ठीक हूँ")
    last = _say(client, start["call_id"], "ravi", "सब ठीक है")
    assert last["done"] and "नमस्ते" in last["reply"]["text"]


def test_silence_and_noise_lines_come_from_the_model(client, claude):
    claude.lines = []
    start = _start(client, "ravi", "ravi")
    claude.lines = [live.NextLine(reply="आप हैं वहाँ? नींद कैसी आई?", end_call=False),
                    live.NextLine(reply="माफ़ कीजिए, फिर से बताइए?", end_call=False)]
    quiet = client.post(f"/api/calls/{start['call_id']}/turn", headers=as_user("ravi"),
                        json={"event": "silence"}).json()
    assert quiet["reply"]["text"] == "आप हैं वहाँ? नींद कैसी आई?"
    assert claude.asked[-1][2] == live.CUE_SILENT
    noise = client.post(f"/api/calls/{start['call_id']}/turn", headers=as_user("ravi"),
                        json={"event": "unclear"}).json()
    assert noise["reply"]["text"] == "माफ़ कीजिए, फिर से बताइए?"
    assert claude.asked[-1][2] == live.CUE_UNCLEAR
