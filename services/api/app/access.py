"""Who can see what. Kept as pure functions so they are easy to test.

Care Lead: everything for members they lead.
Care Circle: depends on the access level the member chose (see docs/product.md).
Member: their own record.
"""

from dataclasses import dataclass
from enum import StrEnum


class Role(StrEnum):
    MEMBER = "member"
    CARE_LEAD = "care_lead"
    CARE_CIRCLE = "care_circle"


class Level(StrEnum):
    NONE = "none"
    ALERTS = "alerts"
    UPDATES = "updates"
    PRIMARY = "primary"
    FULL = "full"  # Care Lead
    SELF = "self"  # the member themself


@dataclass(frozen=True)
class Permissions:
    see_status: bool = False
    see_alerts: bool = False
    see_alert_reason: bool = False  # clinical wording; family gets family_message
    add_observation: bool = False
    see_summaries: bool = False
    see_scores: bool = False
    see_transcripts: bool = False
    see_speech_markers: bool = False
    edit_plan: bool = False
    manage_circle: bool = False  # add or remove caretakers, change the lead caretaker


PERMISSIONS: dict[Level, Permissions] = {
    Level.NONE: Permissions(),
    Level.ALERTS: Permissions(see_status=True, see_alerts=True, add_observation=True),
    Level.UPDATES: Permissions(
        see_status=True, see_alerts=True, add_observation=True,
        see_summaries=True, see_scores=True,
    ),
    Level.PRIMARY: Permissions(
        see_status=True, see_alerts=True, add_observation=True,
        see_summaries=True, see_scores=True, see_transcripts=True, edit_plan=True,
        manage_circle=True,
    ),
    Level.FULL: Permissions(
        see_status=True, see_alerts=True, see_alert_reason=True, add_observation=True,
        see_summaries=True, see_scores=True, see_transcripts=True,
        see_speech_markers=True, edit_plan=True, manage_circle=True,
    ),
    Level.SELF: Permissions(see_status=False, see_summaries=True),
}


def level_for(
    *, role: str, user_id: str, care_lead_id: str, member_user_id: str | None,
    circle_levels: dict[str, str],
) -> Level:
    """Resolve a viewer's access level for one member."""
    if role == Role.CARE_LEAD and user_id == care_lead_id:
        return Level.FULL
    if role == Role.CARE_CIRCLE and user_id in circle_levels:
        return Level(circle_levels[user_id])
    if role == Role.MEMBER and member_user_id == user_id:
        return Level.SELF
    return Level.NONE


def permissions(level: Level) -> Permissions:
    return PERMISSIONS[level]
