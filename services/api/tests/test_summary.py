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


def test_written_summary_is_saved_and_can_be_redone(client, monkeypatch):
    """The model writes a period's summary once; opening it again reuses the saved text,
    and redo writes it again."""

    from app.db import SessionLocal
    from app.models import SavedSummary

    asked: list[str] = []

    def fake(system, prompt, **_):
        asked.append(prompt)
        return f"Summary number {len(asked)}."

    monkeypatch.setattr(summary.llm, "live", lambda: True)
    monkeypatch.setattr(summary.llm, "ask_text", fake)
    end = date.today()
    params = {"start": str(end - timedelta(days=20)), "end": str(end)}
    try:
        first = client.get("/api/members/ravi/summary", headers=LEAD, params=params).json()
        assert first["source"] == "ai" and first["text"] == "Summary number 1."
        assert first["made_at"] and first["can_redo"] is True

        again = client.get("/api/members/ravi/summary", headers=LEAD, params=params).json()
        assert again["text"] == "Summary number 1." and len(asked) == 1

        redone = client.post("/api/members/ravi/summary/redo", headers=LEAD,
                             params=params).json()
        assert redone["text"] == "Summary number 2." and len(asked) == 2

        # Hindi is written (and saved) on its own.
        hindi = client.get("/api/members/ravi/summary", params=params,
                           headers={**LEAD, "Accept-Language": "hi"}).json()
        assert hindi["text"] == "Summary number 3." and "Hindi" in asked[-1]
        assert client.get("/api/members/ravi/summary", headers=LEAD,
                          params=params).json()["text"] == "Summary number 2."
    finally:
        with SessionLocal() as db:
            db.query(SavedSummary).delete()
            db.commit()


def test_redo_without_a_model_keeps_the_plain_summary(client):
    res = client.post("/api/members/ravi/summary/redo", headers=LEAD).json()
    assert res["source"] == "template" and res["can_redo"] is False


def test_points_carry_every_measure_for_the_chart(client):
    res = client.get("/api/members/ravi/summary", headers=LEAD).json()
    with_calls = [p for p in res["points"] if p["calls"]]
    assert all(p["sleep"] is not None and p["meds_known"] for p in with_calls)
    assert all(p["speech_rate"] and 0 <= p["pause_ratio"] <= 1 for p in with_calls)
    # Family with alerts-only access sees none of them.
    fam = client.get("/api/members/ravi/summary", headers=as_user("sunita")).json()
    assert all(p["sleep"] is None and p["speech_rate"] is None and not p["meds_known"]
               for p in fam["points"])
