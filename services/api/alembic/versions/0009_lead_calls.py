"""Who may call the Care Lead, set in the care plan

Revision ID: 0009
Revises: 0008
Create Date: 2026-11-29 18:30:00
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = '0009'
down_revision: str | None = '0008'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table('care_plans') as t:
        t.add_column(sa.Column('no_calls_to_lead', sa.JSON(), nullable=False,
                               server_default='[]'))


def downgrade() -> None:
    with op.batch_alter_table('care_plans') as t:
        t.drop_column('no_calls_to_lead')
