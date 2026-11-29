"""Calls between people: who can call whom, ringing, answering, hanging up, the log."""

from tests.conftest import as_user


def _call(client, caller, to, offer="v=0 offer"):
    return client.post("/api/talk/calls", headers=as_user(caller), json={"to": to, "offer": offer})


def test_contacts_are_the_people_around_the_same_member(client):
    ravi = {c["user_id"] for c in client.get("/api/talk/contacts", headers=as_user("ravi")).json()}
    assert ravi == {"dr-meera", "sunita", "arjun"}
    sunita = client.get("/api/talk/contacts", headers=as_user("sunita")).json()
    assert {c["user_id"] for c in sunita} == {"dr-meera", "arjun", "ravi"}
    lead = {c["user_id"]: c for c in
            client.get("/api/talk/contacts", headers=as_user("dr-meera")).json()}
    assert lead["kamla"]["reach_by"] == "phone" and lead["kamla"]["phone"]
    assert lead["ravi"]["phone"] is None  # numbers only for people reached by phone


def test_strangers_cannot_be_called(client):
    assert _call(client, "sunita", "priya").status_code == 404  # different members
    assert _call(client, "ravi", "ravi").status_code == 404


def test_ring_answer_and_hang_up(client):
    res = _call(client, "sunita", "ravi")
    assert res.status_code == 201, res.text
    call = res.json()
    assert call["status"] == "ringing" and call["answer"] is None
    ringing = client.get("/api/talk/incoming", headers=as_user("ravi")).json()
    assert ringing[0]["id"] == call["id"] and ringing[0]["offer"] == "v=0 offer"
    assert ringing[0]["caller_name"] == "Sunita Sharma"
    # Only the person called can answer.
    assert client.post(f"/api/talk/calls/{call['id']}/answer", headers=as_user("sunita"),
                       json={"answer": "x"}).status_code == 409
    res = client.post(f"/api/talk/calls/{call['id']}/answer", headers=as_user("ravi"),
                      json={"answer": "v=0 answer"})
    assert res.json()["status"] == "accepted"
    seen = client.get(f"/api/talk/calls/{call['id']}", headers=as_user("sunita")).json()
    assert seen["answer"] == "v=0 answer" and seen["offer"] is None
    assert client.get("/api/talk/incoming", headers=as_user("ravi")).json() == []
    ended = client.post(f"/api/talk/calls/{call['id']}/end", headers=as_user("ravi")).json()
    assert ended["status"] == "ended"
    # Other people cannot see it.
    assert client.get(f"/api/talk/calls/{call['id']}", headers=as_user("arjun")).status_code == 404


def test_decline_and_cancel_show_in_both_logs(client):
    declined = _call(client, "arjun", "sunita").json()
    client.post(f"/api/talk/calls/{declined['id']}/decline", headers=as_user("sunita"))
    cancelled = _call(client, "arjun", "sunita").json()
    client.post(f"/api/talk/calls/{cancelled['id']}/end", headers=as_user("arjun"))
    mine = client.get("/api/talk/log", headers=as_user("sunita")).json()["items"]
    by_id = {i["id"]: i for i in mine if i["kind"] == "person"}
    assert by_id[declined["id"]]["outcome"] == "declined"
    assert by_id[cancelled["id"]]["outcome"] == "missed"
    assert by_id[cancelled["id"]]["direction"] == "incoming"
    assert by_id[cancelled["id"]]["other_name"] == "Arjun Mehta"
    theirs = client.get("/api/talk/log", headers=as_user("arjun")).json()["items"]
    assert any(i["id"] == cancelled["id"] and i["direction"] == "outgoing" for i in theirs)


def test_people_without_internet_are_called_on_their_phone(client):
    res = client.post("/api/talk/calls", headers=as_user("priya"), json={"to": "kamla"})
    assert res.status_code == 201, res.text
    call = res.json()
    assert call["channel"] == "phone" and call["status"] == "dialed" and call["tel"]
    log = client.get("/api/talk/log", headers=as_user("priya")).json()["items"]
    assert log[0]["outcome"] == "dialed" and log[0]["channel"] == "phone"


def test_log_is_personal(client):
    """A member sees their Sannidhi calls; a caretaker only calls they were on."""
    ravi = client.get("/api/talk/log", headers=as_user("ravi"), params={"size": 100}).json()
    assert any(i["kind"] == "sannidhi" for i in ravi["items"])
    lead = client.get("/api/talk/log", headers=as_user("dr-meera"), params={"size": 100}).json()
    assert all(i["kind"] == "person" for i in lead["items"])


def test_choosing_how_to_be_reached(client):
    bad = client.put("/api/talk/me", headers=as_user("arjun"), json={"reach_by": "phone"})
    assert bad.status_code == 422  # a phone number is needed
    ok = client.put("/api/talk/me", headers=as_user("arjun"),
                    json={"reach_by": "phone", "phone": "+91 00000 00099"})
    assert ok.json()["reach_by"] == "phone"
    call = client.post("/api/talk/calls", headers=as_user("sunita"), json={"to": "arjun"}).json()
    assert call["channel"] == "phone"
    client.put("/api/talk/me", headers=as_user("arjun"), json={"reach_by": "app"})


def test_log_search_and_filters(client):
    """Search by who; filter by direction, result and kind."""
    ravi = as_user("ravi")
    call = _call(client, "ravi", "sunita").json()
    client.post(f"/api/talk/calls/{call['id']}/end", headers=ravi)  # unanswered: missed

    def log(**params):
        return client.get("/api/talk/log", headers=ravi, params={"size": 100, **params}).json()

    found = log(q="suni")["items"]
    assert found and all(i["other_name"].startswith("Sunita") for i in found)
    assert all(i["kind"] == "sannidhi" for i in log(kind="sannidhi")["items"])
    assert all(i["direction"] == "outgoing" for i in log(direction="outgoing")["items"])
    missed = log(result="missed")["items"]
    assert any(i["id"] == call["id"] for i in missed)
    assert all(i["outcome"] in ("missed", "declined") for i in missed)
    assert all(i["outcome"] == "answered" for i in log(result="answered")["items"])
    assert log(q="nobody-by-this-name")["total"] == 0


def test_care_lead_chooses_who_may_call_them(client):
    lead = as_user("dr-meera")
    plan = client.get("/api/members/ravi", headers=lead).json()["plan"]
    body = {k: plan[k] for k in ("days", "time", "language", "topics", "alert_rule")}
    res = client.put("/api/members/ravi/plan", headers=lead,
                     json={**body, "no_calls_to_lead": ["ravi", "sunita", "stranger"]})
    assert res.json()["no_calls_to_lead"] == ["ravi", "sunita"]  # only people around Ravi

    ravi = {c["user_id"] for c in client.get("/api/talk/contacts", headers=as_user("ravi")).json()}
    assert ravi == {"sunita", "arjun"}  # family still reach each other
    assert _call(client, "ravi", "dr-meera").status_code == 404
    assert _call(client, "sunita", "dr-meera").status_code == 404
    assert _call(client, "arjun", "dr-meera").status_code == 201  # not switched off
    assert _call(client, "dr-meera", "ravi").status_code == 201  # the lead calls anyone

    # Saving the plan without the field keeps the choice.
    client.put("/api/members/ravi/plan", headers=lead, json=body)
    again = client.get("/api/members/ravi", headers=lead).json()["plan"]
    assert again["no_calls_to_lead"] == ["ravi", "sunita"]
