"""Demo data: one Care Lead, three members with six months of calls, and their Care Circles.

Run automatically on startup when the database is empty (SEED_DEMO_DATA=true).
Deterministic, so every teammate and every judge sees the same story.
"""

import random
from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import Session

from app import alerts as alert_rules
from app.i18n import localize
from app.models import (
    Alert,
    Call,
    CarePlan,
    CircleLink,
    Conversation,
    ConversationPerson,
    Member,
    Message,
    User,
)

IST = ZoneInfo("Asia/Kolkata")
WEEKDAY = {"mon": 0, "tue": 1, "wed": 2, "thu": 3, "fri": 4, "sat": 5, "sun": 6}

def _phone(n: int) -> str:
    """A demo number that cannot reach a real person."""
    return f"+91 00000 {n:05d}"


USERS = [
    User(id="dr-meera", name="Dr. Meera Kulkarni", role="care_lead",
         title="Psychiatrist, Pune", org_id="org-dr-meera", verified=True,
         phone=_phone(1)),
    User(id="sunita", name="Sunita Sharma", role="care_circle", title="Ravi's mother",
         org_id="org-dr-meera", phone=_phone(2)),
    User(id="arjun", name="Arjun Mehta", role="care_circle", title="Ravi's friend",
         org_id="org-dr-meera", phone=_phone(3)),
    User(id="priya", name="Priya Iyer", role="care_circle", title="Kamla ji's daughter",
         org_id="org-dr-meera", phone=_phone(4)),
    User(id="ravi", name="Ravi Sharma", role="member", title="Member", org_id="org-dr-meera",
         phone=_phone(5)),
    # Kamla ji keeps a basic phone: people ring her on it rather than in the app.
    User(id="kamla", name="Kamla Iyer", role="member", title="Member", org_id="org-dr-meera",
         phone=_phone(6), reach_by="phone"),
]

MEMBERS = [
    dict(id="ravi", user_id="ravi", name="Ravi Sharma", preferred_name="Ravi", age=34,
         city="Pune", condition="Depression (moderate)", needs=["lives_alone"],
         plan=dict(dictation="Call Monday and Thursday 8 pm in Hindi, ask sleep, medicines, "
                             "mood; alert his mother if mood stays low across two calls.",
                   days=["mon", "thu"], time="20:00", topics=["sleep", "medicines", "mood"],
                   alert_rule="alert his mother if mood stays low across two calls"),
         circle=[("sunita", "Mother", "alerts"), ("arjun", "Friend", "alerts")]),
    dict(id="kamla", user_id="kamla", name="Kamla Iyer", preferred_name="Kamla ji", age=78,
         city="Chennai", condition="Early dementia; hard of hearing",
         needs=["hard_of_hearing", "dementia"],
         plan=dict(dictation="Call Tuesday and Friday 10:30 am in Hindi, speak slowly, ask "
                             "sleep, medicines, mood and light memory questions; inform "
                             "Priya if she sounds confused.",
                   days=["tue", "fri"], time="10:30",
                   topics=["sleep", "medicines", "mood", "memory"],
                   alert_rule="inform Priya if she sounds confused"),
         circle=[("priya", "Daughter", "primary")]),
    dict(id="farida", user_id=None, name="Farida Khan", preferred_name="Farida ji", age=52,
         city="Hyderabad", condition="Generalised anxiety", needs=[],
         plan=dict(dictation="Call Wednesday 6 pm in Hindi, ask sleep, anxiety and mood.",
                   days=["wed"], time="18:00", topics=["sleep", "anxiety", "mood"],
                   alert_rule=""),
         circle=[]),
]

# Hindi transcripts are stored in Devanagari, as the recogniser writes them.
GOOD_TURNS = [
    ("sannidhi", "नमस्ते {name}, मैं सन्निधि। क्या दो मिनट बात कर सकते हैं?"),
    ("member", "हाँ, बोलिए।"),
    ("sannidhi", "कल रात नींद कैसी आई?"),
    ("member", "ठीक थी, सात घंटे सो {slept}।"),
    ("sannidhi", "अच्छा लगा सुनकर। आज की दवाई ली?"),
    ("member", "हाँ, सुबह ले ली।"),
    ("sannidhi", "आज मन कैसा है, एक से दस में?"),
    ("member", "सात।"),
]

RAVI_LOW_TURNS = [
    ("sannidhi", "नमस्ते रवि, मैं सन्निधि। आपका हाल-चाल पूछने के लिए फ़ोन किया। दो मिनट "
                 "बात कर सकते हैं?"),
    ("member", "हाँ... ठीक है।"),
    ("sannidhi", "कल रात नींद कैसी आई?"),
    ("member", "बस चार घंटे। बार बार आँख खुल जाती है।"),
    ("sannidhi", "अच्छा, बार बार उठना सच में थका देता है। आज की दवाई ली?"),
    ("member", "नहीं... दो दिन से नहीं ली। मन नहीं किया।"),
    ("sannidhi", "कोई बात नहीं। क्या अभी ले सकते हैं?"),
    ("member", "हाँ, ले लूँगा।"),
    ("sannidhi", "आज मन कैसा है, एक से दस में?"),
    ("member", "तीन। ठीक ही हूँ... बस थक गया हूँ।"),
    ("sannidhi", "आपने इतनी ईमानदारी से बताया, अच्छा लगा। और कुछ बताना चाहेंगे?"),
    ("member", "नहीं, बस काम का प्रेशर है।"),
    ("sannidhi", "समझ सकती हूँ। अगली बात गुरुवार को। अपना ख्याल रखिए।"),
]


HISTORY_DAYS = 180
WOMEN = {"kamla", "farida"}


def _slots(days: list[str], time: str, n_days: int = HISTORY_DAYS) -> list[datetime]:
    now = datetime.now(IST)
    hour, minute = (int(x) for x in time.split(":"))
    out = []
    for back in range(n_days, 0, -1):
        day = now - timedelta(days=back)
        if day.weekday() in {WEEKDAY[d] for d in days}:
            out.append(day.replace(hour=hour, minute=minute, second=0, microsecond=0))
    return out


def _make_calls(member: dict, rng: random.Random) -> list[Call]:
    plan = member["plan"]
    slots = _slots(plan["days"], plan["time"])
    calls: list[Call] = []
    base_rate = {"ravi": 3.9, "kamla": 3.1, "farida": 4.2}[member["id"]]
    for i, when in enumerate(slots):
        declining = member["id"] == "ravi" and i >= len(slots) - 2
        if declining:
            mood, sleep, meds = rng.choice([3, 4]), round(rng.uniform(3.5, 4.5), 1), False
            rate, pause = round(base_rate * rng.uniform(0.74, 0.8), 2), 0.38
            turns = RAVI_LOW_TURNS
            summary = (f"Sleeping about {sleep:g} hours, missed medicines for two days, mood "
                       f"{mood}/10. Says he is tired from work pressure.")
            summary_hi = (f"करीब {sleep:g} घंटे सो रहे हैं, दो दिन से दवाई छूटी, मूड {mood}/10। "
                          "कहते हैं काम के दबाव से थके हैं।")
            quote = "ठीक ही हूँ... बस थक गया हूँ।"
        else:
            # Kamla had a quieter stretch about three months ago; it passed.
            rough = member["id"] == "kamla" and 80 <= (slots[-1] - when).days <= 100
            mood = rng.choice([4, 5, 5]) if rough else rng.choice([6, 7, 7, 8])
            sleep = round(rng.uniform(5.0, 6.0) if rough else rng.uniform(6.0, 7.5), 1)
            meds = True  # a steady baseline makes the recent change easy to see
            rate, pause = round(base_rate * rng.uniform(0.95, 1.05), 2), 0.22
            name_hi = localize(member["preferred_name"], "hi")
            slept = "गई" if member["id"] in WOMEN else "गया"  # Hindi verbs agree with the speaker
            turns = [(w, t.format(name=name_hi, slept=slept)) for w, t in GOOD_TURNS]
            summary = f"Slept {sleep} hours, medicines {'taken' if meds else 'missed'}, " \
                      f"mood {mood}/10. " + ("Sounded quieter than usual." if rough
                                             else "Sounded like their usual self.")
            summary_hi = f"{sleep} घंटे सोए, दवाई {'ली' if meds else 'छूटी'}, मूड {mood}/10। " \
                         + ("कुछ चुप-चुप लगीं।" if rough else "रोज़ की तरह लगे।")
            quote = f"ठीक थी, सात घंटे सो {slept}।"
        calls.append(Call(
            member_id=member["id"], started_at=when.astimezone(UTC),
            duration_s=rng.randint(150, 330), channel="app" if i % 3 else "phone",
            mode="demo", transcript=[{"who": w, "text": t} for w, t in turns],
            summary=summary, summary_hi=summary_hi, key_quote=quote, mood=mood,
            sleep_hours=sleep, meds_taken=meds,
            risk=False, speech_rate=rate, pause_ratio=pause,
        ))
    # Status of each call = rules applied to that call and the ones before it.
    for i, call in enumerate(calls):
        history = list(reversed(calls[: i + 1]))
        call.status = alert_rules.evaluate([
            alert_rules.CallFacts(mood=c.mood, meds_taken=c.meds_taken, risk=c.risk,
                                  speech_rate=c.speech_rate) for c in history
        ]).status
    return calls


def seed(db: Session) -> bool:
    """Insert demo data if the database is empty. Returns True when it seeded."""
    if db.scalar(select(User).limit(1)):
        return False
    rng = random.Random(7)
    db.add_all(USERS)
    db.flush()
    now = datetime.now(UTC)
    for i, m in enumerate(MEMBERS):
        member = Member(
            id=m["id"], user_id=m["user_id"], care_lead_id="dr-meera", name=m["name"],
            preferred_name=m["preferred_name"], age=m["age"], city=m["city"],
            condition=m["condition"], needs=m["needs"], language="hi-IN",
            phone=_phone(20 + i), consent_at=now - timedelta(days=HISTORY_DAYS + 5),
        )
        db.add(member)
        db.flush()  # the member row must exist before rows that reference it
        db.add(CarePlan(member_id=m["id"], language="hi-IN", **m["plan"]))
        for user_id, relation, level in m["circle"]:
            db.add(CircleLink(member_id=m["id"], user_id=user_id, relation=relation,
                              access_level=level))
        calls = _make_calls(m, rng)
        db.add_all(calls)
        db.flush()
        latest = calls[-1] if calls else None
        if latest and latest.status != "green":
            verdict = alert_rules.evaluate([
                alert_rules.CallFacts(mood=c.mood, meds_taken=c.meds_taken, risk=c.risk,
                                      speech_rate=c.speech_rate) for c in reversed(calls)
            ])
            db.add(Alert(
                member_id=m["id"], call_id=latest.id, level=verdict.status,
                reason=alert_rules.encode_reasons(verdict.reasons),
                family_message=alert_rules.family_message(m["preferred_name"], verdict.status),
                created_at=latest.started_at + timedelta(minutes=6),
            ))
    _seed_chats(db, now)
    db.commit()
    return True


# (chat, minutes ago, author or None for Sannidhi, text, share the latest call?)
CHATS = {
    "ravi": [
        (2900, "dr-meera", "Hello everyone. This group is for anything about Ravi's care. "
                           "I read it during clinic hours.", False),
        (2880, "sunita", "Thank you doctor. He sounded tired on the phone yesterday.", False),
        (380, "dr-meera", "Sharing Thursday's check-in. Mood is lower than his usual and he "
                          "missed medicines for two days.", True),
        (360, "sunita", "I will go over this evening and make sure he takes them.", False),
        (330, "arjun", "I can drop by on Saturday morning too.", False),
    ],
    "kamla": [
        (4300, "priya", "Amma enjoyed the call today, she said the voice was very polite.",
         False),
        (4200, "dr-meera", "Good to hear. Her sleep has been steady this month.", False),
        (1500, "kamla", "मैं ठीक हूँ बेटा। आज मंदिर गई थी।", False),
        (1490, "priya", "बहुत अच्छा अम्मा! शाम को फ़ोन करूँगी।", False),
    ],
}


def _seed_chats(db: Session, now: datetime) -> None:
    """A few real-looking conversations so the chat is not empty in the demo."""
    for member_id, lines in CHATS.items():
        group = Conversation(member_id=member_id, kind="group",
                             created_at=now - timedelta(days=5))
        db.add(group)
        db.flush()
        latest = db.scalar(select(Call).where(Call.member_id == member_id)
                           .order_by(Call.started_at.desc()).limit(1))
        for minutes, author, text, share in lines:
            db.add(Message(conversation_id=group.id, author_id=author, text=text,
                           call_id=latest.id if share and latest else None,
                           created_at=now - timedelta(minutes=minutes)))
    # A private word between Ravi's mother and his doctor.
    direct = Conversation(member_id="ravi", kind="direct", created_at=now - timedelta(days=1))
    db.add(direct)
    db.flush()
    db.add_all([ConversationPerson(conversation_id=direct.id, user_id="sunita"),
                ConversationPerson(conversation_id=direct.id, user_id="dr-meera")])
    db.add_all([
        Message(conversation_id=direct.id, author_id="sunita",
                text="Doctor, should I tell him I saw the summary? I don't want him to feel "
                     "watched.", created_at=now - timedelta(minutes=300)),
        Message(conversation_id=direct.id, author_id="dr-meera",
                text="Gently, yes. Ask how he is sleeping rather than about the medicines "
                     "first.", created_at=now - timedelta(minutes=280)),
    ])


if __name__ == "__main__":
    from app.config import get_settings
    from app.db import SessionLocal

    if not get_settings().seed_demo_data:
        print("SEED_DEMO_DATA is off; skipping demo data")
    else:
        with SessionLocal() as session:
            print("seeded demo data" if seed(session) else "database already has data")
