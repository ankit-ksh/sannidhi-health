"""Who sees what: the rules most costly to get wrong."""

from tests.conftest import as_user


def test_requests_without_a_user_are_rejected(client):
    assert client.get("/api/members").status_code == 401


def test_care_lead_sees_all_their_members_attention_first(client):
    members = client.get("/api/members", headers=as_user("dr-meera")).json()["items"]
    assert [m["id"] for m in members][0] == "ravi"  # amber first
    assert {m["id"] for m in members} == {"ravi", "kamla", "farida"}
    assert members[0]["status"] == "amber" and members[0]["status_reasons"]


def test_care_lead_sees_transcripts_and_speech_markers(client):
    calls = client.get("/api/members/ravi/calls", headers=as_user("dr-meera")).json()["items"]
    assert calls[0]["transcript"] and calls[0]["speech_rate"] is not None


def test_alerts_level_family_sees_status_but_no_details(client):
    ravi = client.get("/api/members/ravi", headers=as_user("sunita")).json()
    assert ravi["status"] == "amber"
    assert ravi["condition"] is None and ravi["status_reasons"] == []
    calls = client.get("/api/members/ravi/calls", headers=as_user("sunita")).json()["items"]
    assert calls[0]["summary"] is None and calls[0]["transcript"] is None
    assert calls[0]["mood"] is None


def test_family_alert_text_has_no_clinical_wording(client):
    alerts = client.get("/api/alerts", headers=as_user("sunita")).json()["items"]
    assert alerts and "Mood" not in alerts[0]["message"]
    lead_alerts = client.get("/api/alerts", headers=as_user("dr-meera")).json()["items"]
    assert any("Mood" in a["message"] for a in lead_alerts)


def test_care_circle_cannot_see_other_members(client):
    assert client.get("/api/members/kamla", headers=as_user("sunita")).status_code == 404


def test_primary_caregiver_sees_transcripts_and_can_edit_plan(client):
    calls = client.get("/api/members/kamla/calls", headers=as_user("priya")).json()["items"]
    assert calls[0]["transcript"] and calls[0]["speech_rate"] is None
    plan = client.get("/api/members/kamla", headers=as_user("priya")).json()["plan"]
    res = client.put("/api/members/kamla/plan", headers=as_user("priya"), json={**plan})
    assert res.status_code == 200


def test_alerts_level_family_cannot_edit_plan(client):
    body = {"days": ["mon"], "time": "09:00", "language": "hi-IN", "topics": ["sleep"]}
    res = client.put("/api/members/ravi/plan", headers=as_user("sunita"), json=body)
    assert res.status_code == 403


def test_member_sees_own_record_only(client):
    assert client.get("/api/members/ravi", headers=as_user("ravi")).status_code == 200
    assert client.get("/api/members/kamla", headers=as_user("ravi")).status_code == 404


def test_observation_requires_text(client):
    res = client.post("/api/members/ravi/observations", headers=as_user("sunita"),
                      json={"text": "  "})
    assert res.status_code == 422


def test_plan_keeps_own_questions_tidied(client):
    body = {"days": ["mon"], "time": "09:00", "language": "hi-IN",
            "topics": ["sleep", "  Do you  remember things? ", "Do you remember things?", ""]}
    res = client.put("/api/members/farida/plan", headers=as_user("dr-meera"), json=body)
    assert res.status_code == 200
    assert res.json()["topics"] == ["sleep", "Do you remember things?"]
    body["topics"] = ["x" * 201]
    assert client.put("/api/members/farida/plan", headers=as_user("dr-meera"),
                      json=body).status_code == 422
