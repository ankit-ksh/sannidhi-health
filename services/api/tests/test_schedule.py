"""Scheduled check-ins: Sannidhi rings the member in the app at the care plan's time."""

from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import delete, update

from app import schedule
from app.db import SessionLocal
from app.models import Call, CarePlan, Member, ScheduledRing
from tests.conftest import as_user

DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]


@pytest.fixture
def plan(client):
    """Kamla ji's plan, changed for one test and put back after (rings and calls too)."""
    with SessionLocal() as db:
        p = db.get(CarePlan, "kamla")
        before = (list(p.days), p.time, p.updated_at)

    def set_(days: list[str], time: str, saved: datetime) -> None:
        with SessionLocal() as db:
            p = db.get(CarePlan, "kamla")
            p.days, p.time, p.updated_at = days, time, saved
            db.commit()

    yield set_
    with SessionLocal() as db:
        p = db.get(CarePlan, "kamla")
        p.days, p.time, p.updated_at = before
        db.execute(delete(ScheduledRing).where(ScheduledRing.member_id == "kamla"))
        db.execute(delete(Call).where(Call.member_id == "kamla", Call.summary == "test"))
        db.commit()


def test_slots_are_india_time():
    p = CarePlan(days=["mon"], time="20:00")
    # Monday 30 Nov 2026, 8 pm in India is 2:30 pm UTC.
    found = schedule.slots(p, datetime(2026, 11, 29, tzinfo=UTC), datetime(2026, 12, 1, tzinfo=UTC))
    assert found == [datetime(2026, 11, 30, 14, 30, tzinfo=UTC)]


def test_rings_in_its_window_then_counts_as_missed(plan):
    slot = datetime(2026, 11, 2, 14, 30, tzinfo=UTC)  # a Monday, 8 pm India time
    plan(["mon"], "20:00", slot - timedelta(days=1))
    with SessionLocal() as db:
        member = db.get(Member, "kamla")
        assert schedule.sweep(db, member, slot - timedelta(minutes=1)) is None
        ringing = schedule.sweep(db, member, slot + timedelta(minutes=2))
        assert ringing is not None and ringing.outcome == "ringing"
        assert schedule.sweep(db, member, slot + timedelta(minutes=11)) is None
        db.refresh(ringing)
        assert ringing.outcome == "missed"


def test_missed_even_when_the_app_was_closed_but_not_before_the_plan(plan):
    slot = datetime(2026, 11, 2, 14, 30, tzinfo=UTC)  # a past Monday, clear of real calls
    plan(["mon", "thu"], "20:00", slot - timedelta(days=1))  # saved on Sunday
    with SessionLocal() as db:
        member = db.get(Member, "kamla")
        schedule.sweep(db, member, slot + timedelta(days=4))  # first look: Friday
        rings = db.query(ScheduledRing).filter_by(member_id="kamla").all()
        # Monday and Thursday missed; the Thursday before the plan was saved never rang.
        assert sorted(r.outcome for r in rings) == ["missed", "missed"]


def test_calling_sannidhi_around_then_counts_as_answered(plan):
    slot = datetime(2026, 11, 2, 14, 30, tzinfo=UTC)  # a past Monday, clear of real calls
    plan(["mon"], "20:00", slot - timedelta(days=1))
    with SessionLocal() as db:
        db.add(Call(member_id="kamla", started_at=slot - timedelta(minutes=3), summary="test"))
        db.commit()
        member = db.get(Member, "kamla")
        assert schedule.sweep(db, member, slot + timedelta(minutes=1)) is None
        assert db.query(ScheduledRing).filter_by(member_id="kamla").one().outcome == "answered"


def _due_now(plan) -> None:
    """A plan whose time was two minutes ago today (India time)."""
    india = datetime.now(UTC) + timedelta(hours=5, minutes=30) - timedelta(minutes=2)
    plan([DAYS[india.weekday()]], india.strftime("%H:%M"), datetime.now(UTC) - timedelta(hours=1))
    # Other tests' calls from a moment ago would count as having talked already.
    with SessionLocal() as db:
        recent = datetime.now(UTC) - 2 * schedule.RING_WINDOW
        db.execute(update(Call).where(Call.member_id == "kamla", Call.started_at > recent)
                   .values(started_at=recent - timedelta(hours=1)))
        db.commit()


def test_the_member_answers(client, plan):
    _due_now(plan)
    due = client.get("/api/schedule/due", headers=as_user("kamla")).json()
    assert due and due["member_id"] == "kamla"
    assert client.get("/api/schedule/due", headers=as_user("dr-meera")).json() is None
    assert client.post(f"/api/schedule/{due['id']}/answer",
                       headers=as_user("ravi")).status_code == 404  # not theirs
    assert client.post(f"/api/schedule/{due['id']}/answer",
                       headers=as_user("kamla")).status_code == 204
    assert client.get("/api/schedule/due", headers=as_user("kamla")).json() is None
    # Answering starts the check-in with Sannidhi as the caller.
    start = client.post("/api/calls/start", headers=as_user("kamla"),
                        json={"member_id": "kamla", "scheduled": True}).json()
    assert "आपने फ़ोन किया" not in start["reply"]["text"]


def test_a_declined_check_in_shows_in_their_calls(client, plan):
    _due_now(plan)
    due = client.get("/api/schedule/due", headers=as_user("kamla")).json()
    assert client.post(f"/api/schedule/{due['id']}/decline",
                       headers=as_user("kamla")).status_code == 204
    log = client.get("/api/talk/log", headers=as_user("kamla"),
                     params={"kind": "sannidhi", "result": "missed"}).json()["items"]
    assert any(i["outcome"] == "declined" and i["other_name"] == "Sannidhi" for i in log)


def test_changing_the_plan_while_it_rings_stops_the_ring(plan):
    slot = datetime(2026, 11, 2, 14, 30, tzinfo=UTC)  # a past Monday, clear of real calls
    plan(["mon"], "20:00", slot - timedelta(days=1))
    with SessionLocal() as db:
        member = db.get(Member, "kamla")
        assert schedule.sweep(db, member, slot + timedelta(minutes=1)) is not None
    plan(["mon"], "20:05", slot + timedelta(minutes=2))  # moved to 8:05 pm while ringing
    with SessionLocal() as db:
        member = db.get(Member, "kamla")
        assert schedule.sweep(db, member, slot + timedelta(minutes=3)) is None
        assert db.query(ScheduledRing).filter_by(member_id="kamla").count() == 0
        ringing = schedule.sweep(db, member, slot + timedelta(minutes=6))
        assert ringing is not None and ringing.slot.replace(tzinfo=UTC) == slot + timedelta(
            minutes=5)
