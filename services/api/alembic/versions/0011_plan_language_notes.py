"""Any call language by name, and notes on dialect

Revision ID: 0011
Revises: 0010
Create Date: 2026-11-30 20:30:00
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = '0011'
down_revision: str | None = '0010'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table('care_plans') as t:
        t.alter_column('language', type_=sa.String(40), existing_type=sa.String(10))
        t.add_column(sa.Column('language_notes', sa.Text(), nullable=False,
                               server_default=''))


def downgrade() -> None:
    with op.batch_alter_table('care_plans') as t:
        t.drop_column('language_notes')
        t.alter_column('language', type_=sa.String(10), existing_type=sa.String(40))
