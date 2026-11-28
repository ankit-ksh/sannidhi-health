"""One language at a time: Hindi in Devanagari or English, chosen by Accept-Language."""

import re

from app.alerts import Reason, encode_reasons, family_message, reasons_text
from app.i18n import parse_lang
from tests.conftest import as_user

DEVANAGARI = re.compile(r"[ऀ-ॿ]")
LATIN_WORD = re.compile(r"[A-Za-z]{3,}")


def hindi(headers: dict) -> dict:
    return {**headers, "Accept-Language": "hi"}


def test_language_header_falls_back_to_english():
    assert parse_lang("hi-IN,en;q=0.8") == "hi"
    assert parse_lang("en-IN") == "en"
    assert parse_lang(None) == "en"
    assert parse_lang("ta") == "en"


def test_reasons_are_stored_as_codes_and_rendered_per_language():
    stored = encode_reasons((Reason("mood_low", 7), Reason("meds_missed")))
    assert stored == "mood_low=7;meds_missed"
    assert "Mood below their usual (7)" in reasons_text(stored, "en")
    hi = reasons_text(stored, "hi")
    assert DEVANAGARI.search(hi) and not LATIN_WORD.search(hi)


def test_family_message_in_hindi_has_no_english_words():
    msg = family_message("रवि", "amber", "hi")
    assert DEVANAGARI.search(msg) and not LATIN_WORD.search(msg)


def test_care_lead_gets_hindi_reasons_and_summaries(client):
    headers = hindi(as_user("dr-meera"))
    ravi = client.get("/api/members/ravi", headers=headers).json()
    assert ravi["status_reasons"]
    assert all(DEVANAGARI.search(r) for r in ravi["status_reasons"])
    calls = client.get("/api/members/ravi/calls", headers=headers).json()["items"]
    assert DEVANAGARI.search(calls[0]["summary"])
    alerts = client.get("/api/alerts", headers=headers).json()["items"]
    assert alerts and all(DEVANAGARI.search(a["message"]) for a in alerts)


def test_english_stays_english(client):
    alerts = client.get("/api/alerts", headers=as_user("sunita")).json()["items"]
    assert alerts and not any(DEVANAGARI.search(a["message"]) for a in alerts)


def test_transcripts_keep_hindi_in_devanagari(client):
    calls = client.get("/api/members/ravi/calls", headers=as_user("dr-meera")).json()["items"]
    for call in calls:  # Sannidhi's side; members' own words are kept as they said them
        for line in call["transcript"] or []:
            if line["who"] == "sannidhi":
                assert DEVANAGARI.search(line["text"]), line


def test_demo_people_and_places_are_in_devanagari_for_hindi(client):
    members = client.get("/api/members", headers=hindi(as_user("dr-meera"))).json()["items"]
    ravi = next(m for m in members if m["id"] == "ravi")
    assert ravi["name"] == "रवि शर्मा" and ravi["city"] == "पुणे"
    users = client.get("/api/demo/users", headers={"Accept-Language": "hi"}).json()
    assert all(DEVANAGARI.search(u["name"]) for u in users)
    english = client.get("/api/members", headers=as_user("dr-meera")).json()["items"]
    assert next(m for m in english if m["id"] == "ravi")["name"] == "Ravi Sharma"


def test_times_always_carry_a_timezone(client):
    calls = client.get("/api/members/ravi/calls", headers=as_user("dr-meera")).json()["items"]
    assert calls[0]["started_at"].endswith(("Z", "+00:00"))
