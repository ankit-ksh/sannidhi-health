"""Chat between the people around a member.

Every member has one group chat: their Care Lead, their Care Circle and (if they have the
app) the member themself. Any two of those people can also chat privately. Who is in a
group follows access to the member, so adding or removing a caretaker changes it at once.

Messages are plain text, or a call shared into the chat. A shared call shows its summary
only to people allowed to see summaries. A worrying message from the member raises an
urgent alert, the same as on a call, and Sannidhi answers with where to get help now.
"""

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app import alerts as alert_rules
from app.access import Level, permissions
from app.auth import access_level, current_user
from app.db import get_db
from app.i18n import Lang, localize, request_lang
from app.models import (
    Alert,
    Call,
    ChatRead,
    Conversation,
    ConversationPerson,
    Member,
    Message,
    User,
)
from app.paging import Page, PageParams, list_page, matches, page_params
from app.schemas import UtcDateTime
from app.voice.understand import is_risk

router = APIRouter(prefix="/api/chats", tags=["chat"])

HELP_TEXT: dict[Lang, str] = {
    "en": "It sounds like things are very hard right now. Your care team has been told. "
          "If you are in danger, please call 112, or Tele-MANAS on 14416 (free, any time).",
    "hi": "लगता है अभी सब बहुत मुश्किल है। आपकी देखभाल टीम को बता दिया गया है। अगर आप ख़तरे "
          "में हैं तो 112 पर, या टेली-मानस 14416 (मुफ़्त, कभी भी) पर फ़ोन करें।",
}


class LastMessage(BaseModel):
    text: str
    author: str
    at: UtcDateTime


class ChatOut(BaseModel):
    id: int
    member_id: str
    member_name: str
    kind: str  # group | direct
    other_id: str | None = None  # direct: the other person
    other_name: str | None = None
    last: LastMessage | None = None
    unread: int = 0


class SharedCall(BaseModel):
    id: int
    at: UtcDateTime
    status: str | None = None
    summary: str | None = None  # only for people who may see summaries


class MessageOut(BaseModel):
    id: int
    author_id: str | None
    author: str  # "Sannidhi" when sent by Sannidhi
    mine: bool
    text: str
    call: SharedCall | None = None
    at: UtcDateTime


class Thread(BaseModel):
    chat: ChatOut
    people: list[str]  # who reads this chat
    items: list[MessageOut]  # oldest first
    has_more: bool


class MessageIn(BaseModel):
    text: str = ""
    call_id: int | None = None


class DirectIn(BaseModel):
    member_id: str
    user_id: str


class Person(BaseModel):
    id: str
    name: str
    role: str


# --- who is around a member ------------------------------------------------------------

def _level(db: Session, user: User, member: Member) -> Level:
    return access_level(user, member)


def _people(db: Session, member: Member) -> list[User]:
    """Everyone in the member's group: Care Lead, Care Circle, and the member if they sign in."""
    ids = [member.care_lead_id, *(c.user_id for c in member.circle)]
    if member.user_id:
        ids.append(member.user_id)
    return [u for u in (db.get(User, i) for i in dict.fromkeys(ids)) if u]


def _my_members(db: Session, user: User) -> list[Member]:
    return [m for m in db.scalars(select(Member).order_by(Member.name))
            if _level(db, user, m) != Level.NONE]


def _group(db: Session, member: Member) -> Conversation:
    conv = db.scalar(select(Conversation).where(Conversation.member_id == member.id,
                                                Conversation.kind == "group"))
    if not conv:
        conv = Conversation(member_id=member.id, kind="group")
        db.add(conv)
        db.flush()
    return conv


def _direct_ids(db: Session, conv: Conversation) -> list[str]:
    return list(db.scalars(select(ConversationPerson.user_id)
                           .where(ConversationPerson.conversation_id == conv.id)))


def _open(db: Session, user: User, chat_id: int) -> tuple[Conversation, Member, Level]:
    """The chat if this person is in it; 404 otherwise (never reveal it exists)."""
    conv = db.get(Conversation, chat_id)
    member = db.get(Member, conv.member_id) if conv else None
    if not conv or not member:
        raise HTTPException(404, "Chat not found")
    level = _level(db, user, member)
    if level == Level.NONE or (conv.kind == "direct" and user.id not in _direct_ids(db, conv)):
        raise HTTPException(404, "Chat not found")
    return conv, member, level


def _author(db: Session, author_id: str | None, lang: Lang) -> str:
    if not author_id:
        return "Sannidhi" if lang == "en" else "सन्निधि"
    u = db.get(User, author_id)
    return localize(u.name, lang) if u else ""


def _chat_out(db: Session, user: User, conv: Conversation, member: Member,
              lang: Lang) -> ChatOut:
    out = ChatOut(id=conv.id, member_id=member.id, kind=conv.kind,
                  member_name=localize(member.preferred_name or member.name, lang))
    if conv.kind == "direct":
        other = next((i for i in _direct_ids(db, conv) if i != user.id), None)
        person = db.get(User, other) if other else None
        out.other_id = other
        out.other_name = localize(person.name, lang) if person else None
    last = db.scalar(select(Message).where(Message.conversation_id == conv.id)
                     .order_by(Message.id.desc()).limit(1))
    if last:
        text = last.text or ("Shared a call" if lang == "en" else "एक कॉल साझा की")
        out.last = LastMessage(text=text, author=_author(db, last.author_id, lang),
                               at=last.created_at)
        seen = db.scalar(select(ChatRead.last_read_id).where(
            ChatRead.conversation_id == conv.id, ChatRead.user_id == user.id)) or 0
        out.unread = db.scalar(select(func.count()).select_from(Message).where(
            Message.conversation_id == conv.id, Message.id > seen,
            (Message.author_id != user.id) | Message.author_id.is_(None))) or 0
    return out


def _message_out(db: Session, user: User, msg: Message, level: Level, lang: Lang) -> MessageOut:
    out = MessageOut(id=msg.id, author_id=msg.author_id, author=_author(db, msg.author_id, lang),
                     mine=msg.author_id == user.id, text=msg.text, at=msg.created_at)
    if msg.call_id:
        call = db.get(Call, msg.call_id)
        if call:
            perms = permissions(level)
            summary = (call.summary_hi or call.summary) if lang == "hi" else call.summary
            out.call = SharedCall(id=call.id, at=call.started_at,
                                  status=call.status if perms.see_status else None,
                                  summary=summary if perms.see_summaries else None)
    return out


def _mark_read(db: Session, user: User, conv: Conversation) -> None:
    newest = db.scalar(select(func.max(Message.id)).where(Message.conversation_id == conv.id))
    if not newest:
        return
    read = db.get(ChatRead, (conv.id, user.id))
    if read:
        read.last_read_id = max(read.last_read_id, newest)
    else:
        db.add(ChatRead(conversation_id=conv.id, user_id=user.id, last_read_id=newest))


# --- routes ------------------------------------------------------------------------------

@router.get("", response_model=Page[ChatOut])
def list_chats(q: str | None = None, p: PageParams = Depends(page_params),
               user: User = Depends(current_user), db: Session = Depends(get_db),
               lang: Lang = Depends(request_lang)):
    """My chats: each member's group and my private chats, most recent first."""
    chats: list[ChatOut] = []
    for member in _my_members(db, user):
        chats.append(_chat_out(db, user, _group(db, member), member, lang))
        mine = select(ConversationPerson.conversation_id).where(
            ConversationPerson.user_id == user.id)
        for conv in db.scalars(select(Conversation).where(
                Conversation.member_id == member.id, Conversation.kind == "direct",
                Conversation.id.in_(mine))):
            chats.append(_chat_out(db, user, conv, member, lang))
    db.commit()  # groups are created the first time anyone looks
    chats = [c for c in chats if matches(q, c.member_name, c.other_name,
                                         c.last.text if c.last else None)]
    chats.sort(key=lambda c: (c.last.at.timestamp() if c.last else 0.0, c.id), reverse=True)
    items, total = list_page(chats, p)
    return Page(items=items, total=total, page=p.page, size=p.size)


@router.get("/unread")
def unread(user: User = Depends(current_user), db: Session = Depends(get_db),
           lang: Lang = Depends(request_lang)) -> dict[str, int]:
    total = 0
    for member in _my_members(db, user):
        conv = _group(db, member)
        total += _chat_out(db, user, conv, member, lang).unread
    mine = select(ConversationPerson.conversation_id).where(ConversationPerson.user_id == user.id)
    for conv in db.scalars(select(Conversation).where(Conversation.id.in_(mine))):
        member = db.get(Member, conv.member_id)
        if member and _level(db, user, member) != Level.NONE:
            total += _chat_out(db, user, conv, member, lang).unread
    db.commit()
    return {"total": total}


@router.get("/people", response_model=list[Person])
def people(member_id: str, user: User = Depends(current_user), db: Session = Depends(get_db),
           lang: Lang = Depends(request_lang)):
    """Who I can message privately about this member."""
    member = db.get(Member, member_id)
    if not member or _level(db, user, member) == Level.NONE:
        raise HTTPException(404, "Member not found")
    return [Person(id=u.id, name=localize(u.name, lang), role=u.role)
            for u in _people(db, member) if u.id != user.id]


@router.post("/direct", response_model=ChatOut)
def open_direct(body: DirectIn, user: User = Depends(current_user),
                db: Session = Depends(get_db), lang: Lang = Depends(request_lang)):
    """The private chat with someone about a member (started if it does not exist yet)."""
    member = db.get(Member, body.member_id)
    if not member or _level(db, user, member) == Level.NONE:
        raise HTTPException(404, "Member not found")
    if body.user_id == user.id or body.user_id not in {u.id for u in _people(db, member)}:
        raise HTTPException(422, "You can only message people who look after this member")
    mine = select(ConversationPerson.conversation_id).where(ConversationPerson.user_id == user.id)
    theirs = select(ConversationPerson.conversation_id).where(
        ConversationPerson.user_id == body.user_id)
    conv = db.scalar(select(Conversation).where(
        Conversation.member_id == member.id, Conversation.kind == "direct",
        Conversation.id.in_(mine), Conversation.id.in_(theirs)))
    if not conv:
        conv = Conversation(member_id=member.id, kind="direct")
        db.add(conv)
        db.flush()
        db.add_all([ConversationPerson(conversation_id=conv.id, user_id=user.id),
                    ConversationPerson(conversation_id=conv.id, user_id=body.user_id)])
    db.commit()
    return _chat_out(db, user, conv, member, lang)


@router.get("/{chat_id}", response_model=Thread)
def thread(chat_id: int, before: int | None = None, size: int = Query(30, ge=1, le=100),
           user: User = Depends(current_user), db: Session = Depends(get_db),
           lang: Lang = Depends(request_lang)):
    """The newest messages (or those before `before`), oldest first. Opening marks it read."""
    conv, member, level = _open(db, user, chat_id)
    stmt = select(Message).where(Message.conversation_id == conv.id)
    if before:
        stmt = stmt.where(Message.id < before)
    rows = list(db.scalars(stmt.order_by(Message.id.desc()).limit(size + 1)))
    has_more = len(rows) > size
    rows = list(reversed(rows[:size]))
    if conv.kind == "group":
        names = [localize(u.name, lang) for u in _people(db, member)]
    else:
        names = [localize(u.name, lang) for u in
                 (db.get(User, i) for i in _direct_ids(db, conv)) if u]
    out = Thread(chat=_chat_out(db, user, conv, member, lang), people=names,
                 items=[_message_out(db, user, m, level, lang) for m in rows],
                 has_more=has_more)
    if not before:
        _mark_read(db, user, conv)
        out.chat.unread = 0
        db.commit()
    return out


@router.post("/{chat_id}/messages", response_model=list[MessageOut], status_code=201)
def send(chat_id: int, body: MessageIn, user: User = Depends(current_user),
         db: Session = Depends(get_db), lang: Lang = Depends(request_lang)):
    """Send a message or share a call. Returns what was added (Sannidhi may add a reply)."""
    conv, member, level = _open(db, user, chat_id)
    text = body.text.strip()[:4000]
    if not text and not body.call_id:
        raise HTTPException(422, "Write a message first")
    if body.call_id:
        call = db.get(Call, body.call_id)
        if not call or call.member_id != member.id:
            raise HTTPException(404, "Call not found")
        if not permissions(level).see_summaries:
            raise HTTPException(403, "You can't share this call")
    msg = Message(conversation_id=conv.id, author_id=user.id, text=text, call_id=body.call_id)
    db.add(msg)
    db.flush()
    added = [msg]

    # The member saying something worrying is treated like a risk statement on a call.
    if user.id == member.user_id and text and is_risk(text):
        db.add(Alert(member_id=member.id, level="red",
                     reason=alert_rules.encode_reasons((alert_rules.Reason("risk"),)),
                     family_message=alert_rules.family_message(member.preferred_name, "red")))
        reply = Message(conversation_id=conv.id, author_id=None, text=HELP_TEXT[lang])
        db.add(reply)
        db.flush()
        added.append(reply)

    _mark_read(db, user, conv)
    db.commit()
    return [_message_out(db, user, m, level, lang) for m in added]
