from tests.conftest import as_user


def _start(client, member_id, user):
    res = client.post("/api/calls/start", headers=as_user(user), json={"member_id": member_id})
    assert res.status_code == 200, res.text
    return res.json()


def _say(client, call_id, user, text):
    res = client.post(f"/api/calls/{call_id}/turn", headers=as_user(user), json={"text": text})
    assert res.status_code == 200, res.text
    return res.json()


def test_care_circle_cannot_start_a_call(client):
    res = client.post("/api/calls/start", headers=as_user("sunita"), json={"member_id": "ravi"})
    assert res.status_code == 403
    res = client.post("/api/calls/start", headers=as_user("ravi"), json={"member_id": "kamla"})
    assert res.status_code == 404


def test_member_call_is_saved_with_facts(client):
    start = _start(client, "kamla", "kamla")
    assert start["slow_voice"] is True and "कमला जी" in start["reply"]["text"]
    assert "caption" not in start["reply"]  # Devanagari only, never romanised Hindi
    cid = start["call_id"]
    turn = _say(client, cid, "kamla", "haan aa rahi hai")
    while not turn["done"]:
        turn = _say(client, cid, "kamla", {
            "sleep": "saat ghante", "medicines": "haan le li", "mood": "aath",
            "memory": "dal chawal", "loneliness": "beti se baat hoti hai",
        }.get(turn["step"], "bas sab theek"))
    res = client.post(f"/api/calls/{cid}/finish", headers=as_user("kamla"),
                      data={"duration_s": "95"})
    assert res.status_code == 200, res.text
    out = res.json()
    assert out["status"] == "green"
    assert "Slept about 7 hours" in out["summary"]
    calls = client.get("/api/members/kamla/calls", headers=as_user("priya")).json()["items"]
    assert calls[0]["mood"] == 8 and calls[0]["duration_s"] == 95
    # A finished call cannot be reused.
    again = client.post(f"/api/calls/{cid}/finish", headers=as_user("kamla"))
    assert again.status_code == 404


def test_call_with_no_answers_is_not_saved(client):
    before = client.get("/api/members/kamla/calls", headers=as_user("priya")).json()["items"]
    start = _start(client, "kamla", "kamla")
    res = client.post(f"/api/calls/{start['call_id']}/finish", headers=as_user("kamla"),
                      data={"duration_s": "24"})
    assert res.status_code == 200, res.text
    out = res.json()
    assert out["call_id"] is None and out["status"] is None and out["reasons"] == []
    after = client.get("/api/members/kamla/calls", headers=as_user("priya")).json()["items"]
    assert len(after) == len(before)
    # Finishing is still one-time.
    again = client.post(f"/api/calls/{start['call_id']}/finish", headers=as_user("kamla"))
    assert again.status_code == 404


def test_risk_call_turns_member_red_and_alerts_family_without_quoting(client):
    cid = _start(client, "ravi", "dr-meera")["call_id"]
    _say(client, cid, "dr-meera", "haan")
    _say(client, cid, "dr-meera", "ab jeene ka mann nahi karta")
    _say(client, cid, "dr-meera", "pata nahi")
    out = client.post(f"/api/calls/{cid}/finish", headers=as_user("dr-meera"),
                      data={"duration_s": "60"}).json()
    assert out["status"] == "red"
    alerts = client.get("/api/alerts", headers=as_user("sunita")).json()["items"]
    red = [a for a in alerts if a["member_id"] == "ravi" and a["level"] == "red"]
    assert red and "jeene" not in (red[0].get("family_message") or "")


def test_call_log_shows_each_person_the_calls_they_may_see(client):
    mine = client.get("/api/calls", headers=as_user("ravi")).json()
    assert mine["total"] > 0 and {c["member_id"] for c in mine["items"]} == {"ravi"}
    lead = client.get("/api/calls", headers=as_user("dr-meera"), params={"size": 100}).json()
    assert {"ravi", "kamla"} <= {c["member_id"] for c in lead["items"]}
    starts = [c["started_at"] for c in lead["items"]]
    assert starts == sorted(starts, reverse=True)  # newest first
    named = client.get("/api/calls", headers=as_user("dr-meera"), params={"q": "Kamla"}).json()
    assert named["total"] and {c["member_id"] for c in named["items"]} == {"kamla"}
    sunita = client.get("/api/calls", headers=as_user("sunita")).json()
    assert {c["member_id"] for c in sunita["items"]} <= {"ravi"}


def test_a_call_the_member_makes_is_incoming(client):
    start = _start(client, "kamla", "kamla")
    _say(client, start["call_id"], "kamla", "haan")
    client.post(f"/api/calls/{start['call_id']}/finish", headers=as_user("kamla"),
                data={"duration_s": "30"})
    log = client.get("/api/calls", headers=as_user("kamla"),
                     params={"direction": "incoming"}).json()
    assert log["items"] and log["items"][0]["direction"] == "incoming"
