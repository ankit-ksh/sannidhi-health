"""Managing a member's Care Circle: who may do it, and one lead caretaker at a time."""

from tests.conftest import as_user

LEAD = as_user("dr-meera")


def circle(client, member="kamla", who=LEAD):
    detail = client.get(f"/api/members/{member}", headers=who).json()
    return {c["user_id"]: c for c in detail["circle"]}


def test_doctor_adds_changes_and_removes_a_caretaker(client):
    res = client.post("/api/members/farida/circle", headers=LEAD,
                      json={"name": "Imran Khan", "relation": "Son", "access_level": "updates"})
    assert res.status_code == 201
    person = next(c for c in res.json() if c["name"] == "Imran Khan")
    assert person["relation"] == "Son" and person["access_level"] == "updates"

    res = client.patch(f"/api/members/farida/circle/{person['user_id']}", headers=LEAD,
                       json={"access_level": "alerts"})
    assert res.json()[0]["access_level"] == "alerts"

    res = client.delete(f"/api/members/farida/circle/{person['user_id']}", headers=LEAD)
    assert res.status_code == 200 and res.json() == []


def test_several_lead_caretakers_and_stepping_down(client):
    # Priya (Kamla's lead caretaker) adds her brother and makes him a lead too.
    priya = as_user("priya")
    res = client.post("/api/members/kamla/circle", headers=priya,
                      json={"name": "Karthik Iyer", "relation": "Son"})
    karthik = next(c["user_id"] for c in res.json() if c["name"] == "Karthik Iyer")
    # While she is the only lead she can't step down or leave.
    assert client.patch("/api/members/kamla/circle/priya", headers=priya,
                        json={"access_level": "updates"}).status_code == 409
    assert client.delete("/api/members/kamla/circle/priya", headers=priya).status_code == 409

    client.patch(f"/api/members/kamla/circle/{karthik}", headers=priya,
                 json={"access_level": "primary", "relation": "Elder son"})
    now = circle(client)
    assert now[karthik]["access_level"] == "primary" and now[karthik]["relation"] == "Elder son"
    assert now["priya"]["access_level"] == "primary"  # two leads now

    # With another lead in place she may step down; then she can't manage any more.
    assert client.patch("/api/members/kamla/circle/priya", headers=priya,
                        json={"access_level": "updates"}).status_code == 200
    assert client.delete(f"/api/members/kamla/circle/{karthik}",
                         headers=priya).status_code == 403

    # The doctor puts it back the way it was.
    client.patch("/api/members/kamla/circle/priya", headers=LEAD,
                 json={"access_level": "primary"})
    client.delete(f"/api/members/kamla/circle/{karthik}", headers=LEAD)
    assert circle(client)["priya"]["access_level"] == "primary" and len(circle(client)) == 1


def test_others_cannot_manage_the_circle(client):
    sunita = as_user("sunita")  # Ravi's mother, alerts only
    assert client.post("/api/members/ravi/circle", headers=sunita,
                       json={"name": "X", "relation": "Y"}).status_code == 403
    assert client.delete("/api/members/ravi/circle/arjun", headers=sunita).status_code == 403
    assert client.post("/api/members/ravi/circle", headers=LEAD,
                       json={"name": " ", "relation": "Friend"}).status_code == 422
    assert client.patch("/api/members/ravi/circle/arjun", headers=LEAD,
                        json={"access_level": "owner"}).status_code == 422


def test_circle_list_is_searchable_and_paged(client):
    res = client.get("/api/members/ravi/circle", headers=LEAD, params={"size": 1}).json()
    assert res["total"] == 2 and len(res["items"]) == 1
    found = client.get("/api/members/ravi/circle", headers=LEAD, params={"q": "friend"}).json()
    assert [c["user_id"] for c in found["items"]] == ["arjun"]
    lead_first = client.get("/api/members/kamla/circle", headers=LEAD).json()["items"]
    assert lead_first[0]["access_level"] == "primary"
    assert client.get("/api/members/ravi/circle",
                      headers=as_user("sunita")).status_code == 403
