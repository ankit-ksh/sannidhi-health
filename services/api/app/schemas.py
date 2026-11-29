"""API request and response shapes.

Optional fields are left empty when the viewer may not see them.
"""

from datetime import UTC, datetime
from typing import Annotated

from pydantic import AfterValidator, BaseModel

from app.i18n import LocalText


def _aware(value: datetime) -> datetime:
    """SQLite drops the timezone; every stored time is UTC, so say so in the response."""
    return value.replace(tzinfo=UTC) if value.tzinfo is None else value


UtcDateTime = Annotated[datetime, AfterValidator(_aware)]


class UserOut(BaseModel):
    id: str
    name: LocalText
    role: str
    title: LocalText
    verified: bool


class CircleOut(BaseModel):
    user_id: str
    name: LocalText
    relation: LocalText
    access_level: str


class PlanOut(BaseModel):
    dictation: LocalText
    days: list[str]
    time: str
    language: str
    topics: list[str]
    alert_rule: LocalText
    updated_at: UtcDateTime


class PlanIn(BaseModel):
    dictation: str = ""
    days: list[str]
    time: str
    language: str
    topics: list[str]
    alert_rule: str = ""


class ParseIn(BaseModel):
    dictation: str


class ParsedPlanOut(BaseModel):
    days: list[str]
    time: str | None
    language: str | None
    topics: list[str]
    alert_rule: str


class CallOut(BaseModel):
    id: int
    member_id: str
    member_name: LocalText
    started_at: UtcDateTime
    duration_s: int
    channel: str
    direction: str = "outgoing"
    status: str | None = None
    summary: str | None = None
    key_quote: str | None = None
    mood: int | None = None
    sleep_hours: float | None = None
    meds_taken: bool | None = None
    speech_rate: float | None = None
    pause_ratio: float | None = None
    transcript: list[dict] | None = None


class AlertOut(BaseModel):
    id: int
    member_id: str
    member_name: LocalText
    level: str
    message: str
    created_at: UtcDateTime
    acknowledged: bool


class ObservationIn(BaseModel):
    text: str


class ObservationOut(BaseModel):
    id: int
    author_name: LocalText
    text: str
    created_at: UtcDateTime


class MemberSummary(BaseModel):
    id: str
    name: LocalText
    preferred_name: LocalText
    age: int
    city: LocalText
    condition: LocalText | None = None
    access_level: str
    status: str | None = None
    status_reasons: list[str] = []
    last_call_at: UtcDateTime | None = None
    next_call: str | None = None
    open_alerts: int = 0


class MemberDetail(MemberSummary):
    language: str
    needs: list[str] = []
    care_lead: UserOut
    circle: list[CircleOut] = []
    plan: PlanOut | None = None
    permissions: dict[str, bool]
