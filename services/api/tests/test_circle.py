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


def test_one_lead_caretaker_and_handing_over(client):
    # Priya (Kamla's lead caretaker) adds her brother and hands the lead role to him.
    priya = as_user("priya")
    res = client.post("/api/members/kamla/circle", headers=priya,
                      json={"name": "Karthik Iyer", "relation": "Son"})
    karthik = next(c["user_id"] for c in res.json() if c["name"] == "Karthik Iyer")
    # She can't step down or leave before someone else leads.
    assert client.patch("/api/members/kamla/circle/priya", headers=priya,
                        json={"access_level": "updates"}).status_code == 409
    assert client.delete("/api/members/kamla/circle/priya", headers=priya).status_code == 409

    client.patch(f"/api/members/kamla/circle/{karthik}", headers=priya,
                 json={"access_level": "primary"})
    now = circle(client)
    assert now[karthik]["access_level"] == "primary"
    assert now["priya"]["access_level"] == "updates"  # previous lead keeps updates
    # Priya is no longer lead, so she can't manage the circle any more.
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
