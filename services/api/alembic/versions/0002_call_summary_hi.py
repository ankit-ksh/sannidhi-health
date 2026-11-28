"""Hindi call summary; alert reasons stored as codes

Revision ID: 0002
Revises: 0001
Create Date: 2026-11-28 21:00:00
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = '0002'
down_revision: str | None = '0001'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column('calls', sa.Column('summary_hi', sa.Text(), nullable=False, server_default=''))


def downgrade() -> None:
    op.drop_column('calls', 'summary_hi')
