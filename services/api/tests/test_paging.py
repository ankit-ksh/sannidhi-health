"""Lists that grow (members, alerts, calls, notes) page, search and filter on the server."""

from tests.conftest import as_user


def test_members_page_with_total(client):
    page = client.get("/api/members?size=1", headers=as_user("dr-meera")).json()
    assert page["size"] == 1 and len(page["items"]) == 1 and page["total"] >= 2
    second = client.get("/api/members?size=1&page=2", headers=as_user("dr-meera")).json()
    assert second["items"][0]["id"] != page["items"][0]["id"]


def test_members_search_and_filter(client):
    lead = as_user("dr-meera")
    found = client.get("/api/members?q=ravi", headers=lead).json()
    assert [m["id"] for m in found["items"]] == ["ravi"]
    # Search works in Devanagari too.
    hindi = client.get("/api/members?q=रवि", headers=lead).json()
    assert [m["id"] for m in hindi["items"]] == ["ravi"]
    amber = client.get("/api/members?status=amber", headers=lead).json()
    assert all(m["status"] == "amber" for m in amber["items"])
    assert client.get("/api/members?sort=nope", headers=lead).status_code == 422


def test_overview_counts_match_the_list(client):
    lead = as_user("dr-meera")
    counts = client.get("/api/members/overview", headers=lead).json()
    members = client.get("/api/members?size=100", headers=lead).json()
    assert counts["total"] == members["total"]
    assert counts["amber"] == sum(m["status"] == "amber" for m in members["items"])


def test_calls_page_and_trend(client):
    lead = as_user("dr-meera")
    page = client.get("/api/members/ravi/calls?size=3", headers=lead).json()
    assert len(page["items"]) == 3 and page["total"] > 3
    starts = [c["started_at"] for c in page["items"]]
    assert starts == sorted(starts, reverse=True)
    trend = client.get("/api/members/ravi/trend?days=30", headers=lead).json()
    assert isinstance(trend, list) and trend


def test_alerts_filter_and_count(client):
    lead = as_user("dr-meera")
    new = client.get("/api/alerts?state=new", headers=lead).json()
    count = client.get("/api/alerts/count", headers=lead).json()
    assert count["new"] == new["total"]
    nobody = client.get("/api/alerts?q=zzz", headers=lead).json()
    assert nobody["total"] == 0 and nobody["items"] == []
