"""The check-in speaks the care plan's language."""

import pytest

from app.db import SessionLocal
from app.models import CarePlan
from app.voice.script import ScriptedCall
from tests.conftest import as_user


@pytest.fixture
def english(client):
    with SessionLocal() as db:
        db.get(CarePlan, "ravi").language = "en-IN"
        db.commit()
    yield
    with SessionLocal() as db:
        db.get(CarePlan, "ravi").language = "hi-IN"
        db.commit()


def test_an_english_plan_gets_an_english_call(client, english):
    start = client.post("/api/calls/start", headers=as_user("ravi"),
                        json={"member_id": "ravi", "scheduled": True}).json()
    assert start["language"] == "en-IN"
    assert start["reply"]["text"].startswith("Namaste Ravi, this is Sannidhi.")
    turn = client.post(f"/api/calls/{start['call_id']}/turn", headers=as_user("ravi"),
                       json={"text": "yes"}).json()
    assert "How did you sleep last night?" in turn["reply"]["text"]


def test_a_hindi_plan_stays_hindi(client):
    start = client.post("/api/calls/start", headers=as_user("ravi"),
                        json={"member_id": "ravi"}).json()
    assert start["language"] == "hi-IN" and "सन्निधि" in start["reply"]["text"]


def test_every_scripted_line_has_english():
    c = ScriptedCall("Ravi", "Dr. Meera", ["sleep", "medicines", "mood"], [], "Sunita",
                     lang="en")
    said = [c.opening().text]
    for answer in ["yes", "about 6 hours", "yes", "7", "nothing else"]:
        said.append(c.reply(answer).text)
    assert c.done
    assert not any("ऀ" <= ch <= "ॿ" for line in said for ch in line), said


@pytest.fixture
def restore_ravi_plan(client):
    before = client.get("/api/members/ravi", headers=as_user("dr-meera")).json()["plan"]
    yield
    client.put("/api/members/ravi/plan", headers=as_user("dr-meera"),
               json={**before, "language_notes": before.get("language_notes", "")})


def test_any_language_by_name_with_notes_on_dialect(client, restore_ravi_plan):
    plan = client.get("/api/members/ravi", headers=as_user("dr-meera")).json()["plan"]
    res = client.put("/api/members/ravi/plan", headers=as_user("dr-meera"),
                     json={**plan, "language": "Bhojpuri",
                           "language_notes": "  Speaks Bhojpuri from Ballia; says 'rauwa'.  "})
    assert res.status_code == 200
    assert res.json()["language"] == "Bhojpuri"
    assert res.json()["language_notes"] == "Speaks Bhojpuri from Ballia; says 'rauwa'."
    start = client.post("/api/calls/start", headers=as_user("ravi"),
                        json={"member_id": "ravi", "scheduled": True}).json()
    # Voice and hearing need a code they know; the fixed lines fall back to Hindi.
    assert start["language"] == "hi-IN" and "सन्निधि" in start["reply"]["text"]
    assert client.put("/api/members/ravi/plan", headers=as_user("dr-meera"),
                      json={**plan, "language": ""}).status_code == 422


def test_the_model_is_told_the_language_and_the_notes():
    from app.voice import live

    ctx = live.CallContext(member_name="Ravi", care_lead="Dr. Meera", topics=["sleep"],
                           needs=[], circle_name=None, last_call=None, member_called=False,
                           language="Bhojpuri", language_notes="From Ballia; says 'rauwa'.")
    system = live._system(ctx)
    assert "This call is in Bhojpuri" in system and "says 'rauwa'" in system
    gujarati = live._system(live.CallContext(**{**ctx.__dict__, "language": "gu-IN",
                                                "language_notes": ""}))
    assert "Gujarati in Gujarati script" in gujarati and "Notes from" not in gujarati


def test_gujarati_from_a_spoken_plan():
    from app.plan_parser import parse_plan

    assert parse_plan("Call every Monday at 10 am in Gujarati").language == "gu-IN"
