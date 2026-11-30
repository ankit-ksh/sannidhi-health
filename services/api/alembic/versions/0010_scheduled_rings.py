"""Scheduled check-ins: Sannidhi rings the member in the app at the care plan's time

Revision ID: 0010
Revises: 0009
Create Date: 2026-11-30 10:00:00
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = '0010'
down_revision: str | None = '0009'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        'scheduled_rings',
        sa.Column('id', sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column('member_id', sa.String(length=64), sa.ForeignKey('members.id'),
                  nullable=False),
        sa.Column('slot', sa.DateTime(timezone=True), nullable=False),
        sa.Column('outcome', sa.String(10), nullable=False, server_default='ringing'),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint('member_id', 'slot', name='uq_scheduled_ring_slot'),
    )
    op.create_index('ix_scheduled_rings_member_id', 'scheduled_rings', ['member_id'])
    op.create_index('ix_scheduled_rings_slot', 'scheduled_rings', ['slot'])


def downgrade() -> None:
    op.drop_index('ix_scheduled_rings_slot', 'scheduled_rings')
    op.drop_index('ix_scheduled_rings_member_id', 'scheduled_rings')
    op.drop_table('scheduled_rings')
