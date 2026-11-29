"""Saved written summaries, so a period is summarised once until its calls change

Revision ID: 0006
Revises: 0005
Create Date: 2026-11-29 20:00:00
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = '0006'
down_revision: str | None = '0005'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        'saved_summaries',
        sa.Column('id', sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column('member_id', sa.String(64), sa.ForeignKey('members.id'), nullable=False,
                  index=True),
        sa.Column('lang', sa.String(2), nullable=False),
        sa.Column('calls_key', sa.String(64), nullable=False, index=True),
        sa.Column('text', sa.Text(), nullable=False),
        sa.Column('made_at', sa.DateTime(timezone=True), nullable=False),
    )


def downgrade() -> None:
    op.drop_table('saved_summaries')
