"""A member's calls summarised over a chosen stretch of time."""

from datetime import date, timedelta

from app import summary
from tests.conftest import as_user

LEAD = as_user("dr-meera")


def test_last_week_counts_and_daily_points(client):
    end = date.today()
    res = client.get("/api/members/ravi/summary", headers=LEAD,
                     params={"start": str(end - timedelta(days=6)), "end": str(end)}).json()
    assert res["bucket"] == "day"
    assert res["stats"]["calls"] == sum(p["calls"] for p in res["points"])
    assert 1 <= res["stats"]["calls"] <= 3  # Ravi is called twice a week
    # Ravi's recent calls are the low ones: missed medicines, needs attention.
    assert res["stats"]["meds_taken"] < res["stats"]["meds_known"]
    assert res["stats"]["attention"] >= 1
    assert res["text"] and res["source"] == "template"
    quote = res["quotes"][0]
    assert quote["day"] <= str(end) and quote["text"]
    assert sum(p["meds_missed"] for p in res["points"]) >= 1


def test_all_time_uses_months_and_covers_every_call(client):
    res = client.get("/api/members/kamla/summary", headers=LEAD).json()
    calls = client.get("/api/members/kamla/calls?size=1", headers=LEAD).json()["total"]
    assert res["start"] is None and res["bucket"] == "month"
    assert res["stats"]["calls"] == calls
    assert len(res["points"]) >= 6


def test_long_range_is_weekly_and_hindi_text(client):
    end = date.today()
    res = client.get("/api/members/kamla/summary",
                     headers={**LEAD, "Accept-Language": "hi"},
                     params={"start": str(end - timedelta(days=89)), "end": str(end)}).json()
    assert res["bucket"] == "week"
    assert "कॉल" in res["text"]


def test_bad_range_and_empty_range(client):
    bad = client.get("/api/members/ravi/summary", headers=LEAD,
                     params={"start": "2026-05-02", "end": "2026-05-01"})
    assert bad.status_code == 422
    empty = client.get("/api/members/ravi/summary", headers=LEAD,
                       params={"start": "2020-01-01", "end": "2020-01-31"}).json()
    assert empty["stats"]["calls"] == 0 and empty["points"] == []


def test_family_with_alerts_access_sees_no_numbers_or_words(client):
    res = client.get("/api/members/ravi/summary", headers=as_user("sunita")).json()
    assert res["stats"]["mood"] is None and res["text"] is None and res["quotes"] == []
    assert all(p["mood"] is None for p in res["points"])
    assert client.get("/api/members/kamla/summary",
                      headers=as_user("sunita")).status_code == 404


def test_template_text_and_buckets():
    s = summary.Stats(calls=4, mood=6.5, mood_change=-2.0, sleep=6.0, sleep_change=0.2,
                      meds_taken=3, meds_known=4, attention=1)
    text = summary.template_text(s, "en", "Ravi")
    assert text.startswith("Ravi has had a harder stretch.")
    assert "4 calls" in text and "2 points lower in the second half" in text
    assert "3 of 4" in text
    s.watch = 1
    assert "1 other call had a low mood" in summary.template_text(s, "en")
    assert summary.bucket_for(date(2026, 1, 1), date(2026, 1, 31)) == "day"
    assert summary.bucket_for(date(2026, 1, 1), date(2026, 12, 31)) == "month"
    assert summary.bucket_start(date(2026, 11, 29), "week") == date(2026, 11, 23)
