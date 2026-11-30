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
