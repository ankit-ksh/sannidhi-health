"""Database models. Role and access-level values are plain strings (see app.access)."""

from datetime import UTC, datetime

from sqlalchemy import (
    JSON,
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base


def utcnow() -> datetime:
    return datetime.now(UTC)


class User(Base):
    """Anyone who signs in: a Care Lead, a Care Circle member, or a Member with the app."""

    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    role: Mapped[str] = mapped_column(String(20))  # member | care_lead | care_circle
    title: Mapped[str] = mapped_column(String(120), default="")  # e.g. "Psychiatrist, Pune"
    email: Mapped[str] = mapped_column(String(200), default="")
    phone: Mapped[str] = mapped_column(String(20), default="")
    # How people reach them: "app" (in-app calls) or "phone" (no internet, a basic phone).
    reach_by: Mapped[str] = mapped_column(String(10), default="app", server_default="app")
    org_id: Mapped[str] = mapped_column(String(64))  # one-person org per Care Lead for now
    verified: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Member(Base):
    """The person Sannidhi calls."""

    __tablename__ = "members"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    care_lead_id: Mapped[str] = mapped_column(ForeignKey("users.id"))
    name: Mapped[str] = mapped_column(String(120))
    preferred_name: Mapped[str] = mapped_column(String(120))  # how Sannidhi addresses them
    age: Mapped[int] = mapped_column(Integer)
    city: Mapped[str] = mapped_column(String(80), default="")
    language: Mapped[str] = mapped_column(String(10), default="hi-IN")
    condition: Mapped[str] = mapped_column(String(200), default="")
    needs: Mapped[list[str]] = mapped_column(JSON, default=list)  # e.g. ["hard_of_hearing"]
    phone: Mapped[str] = mapped_column(String(20), default="")
    consent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    circle: Mapped[list["CircleLink"]] = relationship(back_populates="member")
    plan: Mapped["CarePlan | None"] = relationship(back_populates="member", uselist=False)


class CircleLink(Base):
    """Links a Care Circle user to a member, at the access level the member chose."""

    __tablename__ = "circle_links"

    member_id: Mapped[str] = mapped_column(ForeignKey("members.id"), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), primary_key=True)
    relation: Mapped[str] = mapped_column(String(60))  # "Mother", "Friend", "Daughter"
    access_level: Mapped[str] = mapped_column(String(20))  # alerts | updates | primary

    member: Mapped[Member] = relationship(back_populates="circle")
    user: Mapped[User] = relationship()


class CarePlan(Base):
    __tablename__ = "care_plans"

    member_id: Mapped[str] = mapped_column(ForeignKey("members.id"), primary_key=True)
    dictation: Mapped[str] = mapped_column(Text, default="")  # what the Care Lead said
    days: Mapped[list[str]] = mapped_column(JSON, default=list)  # ["mon", "thu"]
    time: Mapped[str] = mapped_column(String(5), default="10:00")  # 24h HH:MM
    # A code ("hi-IN", "gu-IN", ...) or any other language by name ("Bhojpuri").
    language: Mapped[str] = mapped_column(String(40), default="hi-IN")
    # How to speak with them: dialect, words they use ("Marwari-flavoured Hindi").
    language_notes: Mapped[str] = mapped_column(Text, default="")
    topics: Mapped[list[str]] = mapped_column(JSON, default=list)  # sleep, medicines, mood...
    alert_rule: Mapped[str] = mapped_column(Text, default="")
    # People (the member, someone in their circle) the Care Lead chose not to take calls
    # from. Everyone else who looks after the member may call the Care Lead.
    no_calls_to_lead: Mapped[list[str]] = mapped_column(JSON, default=list)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    member: Mapped[Member] = relationship(back_populates="plan")


class Call(Base):
    __tablename__ = "calls"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    member_id: Mapped[str] = mapped_column(ForeignKey("members.id"), index=True)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    duration_s: Mapped[int] = mapped_column(Integer, default=0)
    channel: Mapped[str] = mapped_column(String(10), default="app")  # app | phone
    mode: Mapped[str] = mapped_column(String(10), default="demo")  # demo | live
    # outgoing: Sannidhi called the member · incoming: the member rang Sannidhi
    direction: Mapped[str] = mapped_column(String(10), default="outgoing",
                                           server_default="outgoing")
    transcript: Mapped[list[dict]] = mapped_column(JSON, default=list)  # [{who, text}]
    summary: Mapped[str] = mapped_column(Text, default="")  # English
    summary_hi: Mapped[str] = mapped_column(Text, default="")  # Hindi (Devanagari)
    key_quote: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[str] = mapped_column(String(10), default="green")  # green | amber | red
    mood: Mapped[int | None] = mapped_column(Integer, nullable=True)  # 1-10
    sleep_hours: Mapped[float | None] = mapped_column(Float, nullable=True)
    meds_taken: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    risk: Mapped[bool] = mapped_column(Boolean, default=False)
    speech_rate: Mapped[float | None] = mapped_column(Float, nullable=True)  # syllables/sec
    pause_ratio: Mapped[float | None] = mapped_column(Float, nullable=True)  # share of silence

    member: Mapped[Member] = relationship()


class Alert(Base):
    __tablename__ = "alerts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    member_id: Mapped[str] = mapped_column(ForeignKey("members.id"), index=True)
    call_id: Mapped[int | None] = mapped_column(ForeignKey("calls.id"), nullable=True)
    level: Mapped[str] = mapped_column(String(10))  # amber | red
    reason: Mapped[str] = mapped_column(Text)  # codes, see alerts.encode_reasons
    family_message: Mapped[str] = mapped_column(Text)  # English; rendered per language
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    acknowledged_by: Mapped[str | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    acknowledged_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class Observation(Base):
    __tablename__ = "observations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    member_id: Mapped[str] = mapped_column(ForeignKey("members.id"), index=True)
    author_id: Mapped[str] = mapped_column(ForeignKey("users.id"))
    text: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Conversation(Base):
    """A chat about one member: their group (everyone who looks after them, and the member)
    or a private chat between two of those people."""

    __tablename__ = "conversations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    member_id: Mapped[str] = mapped_column(ForeignKey("members.id"), index=True)
    kind: Mapped[str] = mapped_column(String(10))  # group | direct
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class ConversationPerson(Base):
    """The two people in a private chat (a group's people come from access to the member)."""

    __tablename__ = "conversation_people"

    conversation_id: Mapped[int] = mapped_column(ForeignKey("conversations.id"),
                                                 primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), primary_key=True)


class Message(Base):
    __tablename__ = "messages"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    conversation_id: Mapped[int] = mapped_column(ForeignKey("conversations.id"), index=True)
    author_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    text: Mapped[str] = mapped_column(Text, default="")  # no author = Sannidhi itself
    call_id: Mapped[int | None] = mapped_column(ForeignKey("calls.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class ChatRead(Base):
    """The newest message each person has seen in a chat (for unread counts)."""

    __tablename__ = "chat_reads"

    conversation_id: Mapped[int] = mapped_column(ForeignKey("conversations.id"),
                                                 primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), primary_key=True)
    last_read_id: Mapped[int] = mapped_column(Integer, default=0)


class PersonCall(Base):
    """A call between two people. In the app it is WebRTC, signalled through these rows
    (one offer, one answer); on the phone it is a dial-out we can only log as tried."""

    __tablename__ = "person_calls"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    caller_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    callee_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    channel: Mapped[str] = mapped_column(String(10))  # app | phone
    # ringing → accepted → ended, or declined / missed / cancelled; phone calls: dialed
    status: Mapped[str] = mapped_column(String(12))
    offer: Mapped[str] = mapped_column(Text, default="")  # WebRTC session descriptions
    answer: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow,
                                                 index=True)
    answered_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    caller: Mapped[User] = relationship(foreign_keys=[caller_id])
    callee: Mapped[User] = relationship(foreign_keys=[callee_id])


class SavedSummary(Base):
    """A written summary of a member's calls, kept so opening the page again does not ask
    the model again. Keyed by the exact calls it covers: a new call makes a new one."""

    __tablename__ = "saved_summaries"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    member_id: Mapped[str] = mapped_column(ForeignKey("members.id"), index=True)
    lang: Mapped[str] = mapped_column(String(2))
    calls_key: Mapped[str] = mapped_column(String(64), index=True)  # hash of the call ids
    text: Mapped[str] = mapped_column(Text)
    made_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class AiSetup(Base):
    """The AI setup saved from the admin page (one row). Empty fields fall back to .env.
    Keys are encrypted with a key made from ADMIN_TOKEN (see app.ai_setup)."""

    __tablename__ = "ai_setup"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    provider: Mapped[str] = mapped_column(String(20), default="")
    model: Mapped[str] = mapped_column(String(200), default="")
    summary_model: Mapped[str] = mapped_column(String(200), default="")
    keys_encrypted: Mapped[str] = mapped_column(Text, default="")
    voice_provider: Mapped[str] = mapped_column(String(20), default="")
    voice: Mapped[str] = mapped_column(String(100), default="")
    voice_model: Mapped[str] = mapped_column(String(200), default="")
    saved_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class ScheduledRing(Base):
    """Sannidhi ringing the member in the app at the care plan's time (one per slot).

    ringing → answered (they took it, or rang Sannidhi themselves around then),
    declined, or missed (nobody answered within the ring window)."""

    __tablename__ = "scheduled_rings"
    __table_args__ = (UniqueConstraint("member_id", "slot", name="uq_scheduled_ring_slot"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    member_id: Mapped[str] = mapped_column(ForeignKey("members.id"), index=True)
    slot: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)  # the plan's time
    outcome: Mapped[str] = mapped_column(String(10), default="ringing")
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
