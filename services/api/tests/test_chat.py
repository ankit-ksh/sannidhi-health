"""Chat: a group per member, private chats, who can read what, and the safety net."""

from tests.conftest import as_user

LEAD = as_user("dr-meera")


def chats(client, who):
    return client.get("/api/chats", headers=who).json()["items"]


def group(client, who, member):
    return next(c for c in chats(client, who) if c["kind"] == "group" and c["member_id"] == member)


def test_each_person_sees_the_groups_of_people_they_look_after(client):
    lead = {(c["member_id"], c["kind"]) for c in chats(client, LEAD)}
    assert {("ravi", "group"), ("kamla", "group"), ("farida", "group")} <= lead
    sunita = {(c["member_id"], c["kind"]) for c in chats(client, as_user("sunita"))}
    assert ("ravi", "group") in sunita and ("kamla", "group") not in sunita
    assert ("ravi", "direct") in sunita  # her private chat with the doctor
    # Arjun is not in that private chat.
    arjun = chats(client, as_user("arjun"))
    assert all(c["kind"] == "group" for c in arjun)
    direct = next(c for c in chats(client, LEAD) if c["kind"] == "direct")
    assert client.get(f"/api/chats/{direct['id']}",
                      headers=as_user("arjun")).status_code == 404


def test_send_read_and_unread(client):
    g = group(client, LEAD, "farida")
    sent = client.post(f"/api/chats/{g['id']}/messages", headers=LEAD,
                       json={"text": "Hello Farida ji's group"})
    assert sent.status_code == 201 and sent.json()[0]["mine"]
    thread = client.get(f"/api/chats/{g['id']}", headers=LEAD).json()
    assert thread["items"][-1]["text"] == "Hello Farida ji's group"
    assert client.post(f"/api/chats/{g['id']}/messages", headers=LEAD,
                       json={"text": "  "}).status_code == 422
    # Priya has unread messages in Kamla's group until she opens it.
    before = client.get("/api/chats/unread", headers=as_user("priya")).json()["total"]
    kg = group(client, as_user("priya"), "kamla")
    client.post(f"/api/chats/{kg['id']}/messages", headers=LEAD, json={"text": "Update soon"})
    assert client.get("/api/chats/unread",
                      headers=as_user("priya")).json()["total"] == before + 1
    client.get(f"/api/chats/{kg['id']}", headers=as_user("priya"))
    assert client.get("/api/chats/unread", headers=as_user("priya")).json()["total"] == 0


def test_shared_call_summary_follows_access(client):
    g = group(client, LEAD, "ravi")
    shared = [m for m in client.get(f"/api/chats/{g['id']}", headers=LEAD).json()["items"]
              if m["call"]]
    assert shared and shared[0]["call"]["summary"]
    # Sunita (alerts only) sees that a call was shared, not what it said.
    for_sunita = [m for m in client.get(f"/api/chats/{g['id']}",
                                        headers=as_user("sunita")).json()["items"] if m["call"]]
    assert for_sunita[0]["call"]["summary"] is None
    # And she can't share calls herself.
    call_id = shared[0]["call"]["id"]
    assert client.post(f"/api/chats/{g['id']}/messages", headers=as_user("sunita"),
                       json={"call_id": call_id}).status_code == 403


def test_private_chat_only_with_people_around_the_member(client):
    res = client.post("/api/chats/direct", headers=as_user("priya"),
                      json={"member_id": "kamla", "user_id": "dr-meera"})
    assert res.status_code == 200 and res.json()["other_id"] == "dr-meera"
    again = client.post("/api/chats/direct", headers=as_user("priya"),
                        json={"member_id": "kamla", "user_id": "dr-meera"}).json()
    assert again["id"] == res.json()["id"]  # the same chat, not a new one
    assert client.post("/api/chats/direct", headers=as_user("priya"),
                       json={"member_id": "kamla", "user_id": "sunita"}).status_code == 422
    people = client.get("/api/chats/people", headers=as_user("kamla"),
                        params={"member_id": "kamla"}).json()
    assert {p["id"] for p in people} == {"dr-meera", "priya"}


def test_worrying_message_from_member_raises_an_urgent_alert(client):
    kamla = as_user("kamla")
    g = group(client, kamla, "kamla")
    before = client.get("/api/alerts", headers=LEAD,
                        params={"member_id": "kamla", "size": 1}).json()["total"]
    added = client.post(f"/api/chats/{g['id']}/messages", headers=kamla,
                        json={"text": "मैं जीना नहीं चाहती"}).json()
    assert len(added) == 2 and added[1]["author_id"] is None and "14416" in added[1]["text"]
    after = client.get("/api/alerts", headers=LEAD,
                       params={"member_id": "kamla", "size": 1}).json()
    assert after["total"] == before + 1 and after["items"][0]["level"] == "red"
