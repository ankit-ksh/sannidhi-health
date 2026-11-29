"""Call direction: Sannidhi called the member, or the member rang Sannidhi

Revision ID: 0004
Revises: 0003
Create Date: 2026-11-29 14:00:00
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = '0004'
down_revision: str | None = '0003'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column('calls', sa.Column('direction', sa.String(10), nullable=False,
                                     server_default='outgoing'))


def downgrade() -> None:
    op.drop_column('calls', 'direction')
