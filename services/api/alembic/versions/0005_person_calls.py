"""Calls between people: in-app (WebRTC) or on the phone; how each person is reached

Revision ID: 0005
Revises: 0004
Create Date: 2026-11-29 16:00:00
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = '0005'
down_revision: str | None = '0004'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column('users', sa.Column('reach_by', sa.String(10), nullable=False,
                                     server_default='app'))
    op.create_table(
        'person_calls',
        sa.Column('id', sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column('caller_id', sa.String(64), sa.ForeignKey('users.id'), nullable=False,
                  index=True),
        sa.Column('callee_id', sa.String(64), sa.ForeignKey('users.id'), nullable=False,
                  index=True),
        sa.Column('channel', sa.String(10), nullable=False),
        sa.Column('status', sa.String(12), nullable=False),
        sa.Column('offer', sa.Text(), nullable=False, server_default=''),
        sa.Column('answer', sa.Text(), nullable=False, server_default=''),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, index=True),
        sa.Column('answered_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('ended_at', sa.DateTime(timezone=True), nullable=True),
    )


def downgrade() -> None:
    op.drop_table('person_calls')
    op.drop_column('users', 'reach_by')
