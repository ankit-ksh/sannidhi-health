"""Who is calling, and what they may see about a member.

Round 2 uses demo sign-in: the app sends `X-Demo-User: <user id>` (role switcher).
Real login (Logto) replaces `current_user` later; the access rules stay the same.
"""

from fastapi import Depends, Header, HTTPException
from sqlalchemy.orm import Session

from app.access import Level, Permissions, level_for, permissions
from app.db import get_db
from app.models import Member, User


def current_user(
    x_demo_user: str | None = Header(default=None), db: Session = Depends(get_db)
) -> User:
    if not x_demo_user:
        raise HTTPException(401, "Pick a demo user (X-Demo-User header)")
    user = db.get(User, x_demo_user)
    if not user:
        raise HTTPException(401, "Unknown demo user")
    return user


def access_level(user: User, member: Member) -> Level:
    circle = {link.user_id: link.access_level for link in member.circle}
    return level_for(
        role=user.role, user_id=user.id, care_lead_id=member.care_lead_id,
        member_user_id=member.user_id, circle_levels=circle,
    )


def member_access(db: Session, user: User, member_id: str) -> tuple[Member, Level, Permissions]:
    """The member plus the caller's level and permissions; 404 if they have no access."""
    member = db.get(Member, member_id)
    if not member:
        raise HTTPException(404, "Member not found")
    level = access_level(user, member)
    if level == Level.NONE:
        raise HTTPException(404, "Member not found")  # don't reveal existence
    return member, level, permissions(level)
