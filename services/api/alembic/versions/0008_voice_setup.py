"""Sannidhi's voice in calls, chosen on the admin page: provider, character and model

Revision ID: 0008
Revises: 0007
Create Date: 2026-11-29 23:30:00
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = '0008'
down_revision: str | None = '0007'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table('ai_setup') as t:
        t.add_column(sa.Column('voice_provider', sa.String(20), nullable=False,
                               server_default=''))
        t.add_column(sa.Column('voice', sa.String(100), nullable=False, server_default=''))
        t.add_column(sa.Column('voice_model', sa.String(200), nullable=False,
                               server_default=''))


def downgrade() -> None:
    with op.batch_alter_table('ai_setup') as t:
        t.drop_column('voice_model')
        t.drop_column('voice')
        t.drop_column('voice_provider')
