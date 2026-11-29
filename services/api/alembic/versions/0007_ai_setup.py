"""The AI setup saved from the admin page: provider, models and encrypted keys

Revision ID: 0007
Revises: 0006
Create Date: 2026-11-29 23:00:00
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = '0007'
down_revision: str | None = '0006'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        'ai_setup',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('provider', sa.String(20), nullable=False, server_default=''),
        sa.Column('model', sa.String(200), nullable=False, server_default=''),
        sa.Column('summary_model', sa.String(200), nullable=False, server_default=''),
        sa.Column('keys_encrypted', sa.Text(), nullable=False, server_default=''),
        sa.Column('saved_at', sa.DateTime(timezone=True), nullable=False),
    )


def downgrade() -> None:
    op.drop_table('ai_setup')
