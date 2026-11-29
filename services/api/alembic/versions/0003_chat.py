"""Chat: a group per member, private chats, messages and read markers

Revision ID: 0003
Revises: 0002
Create Date: 2026-11-29 12:00:00
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = '0003'
down_revision: str | None = '0002'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        'conversations',
        sa.Column('id', sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column('member_id', sa.String(64), sa.ForeignKey('members.id'), nullable=False),
        sa.Column('kind', sa.String(10), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index('ix_conversations_member_id', 'conversations', ['member_id'])
    op.create_table(
        'conversation_people',
        sa.Column('conversation_id', sa.Integer(), sa.ForeignKey('conversations.id'),
                  primary_key=True),
        sa.Column('user_id', sa.String(64), sa.ForeignKey('users.id'), primary_key=True),
    )
    op.create_table(
        'messages',
        sa.Column('id', sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column('conversation_id', sa.Integer(), sa.ForeignKey('conversations.id'),
                  nullable=False),
        sa.Column('author_id', sa.String(64), sa.ForeignKey('users.id'), nullable=True),
        sa.Column('text', sa.Text(), nullable=False, server_default=''),
        sa.Column('call_id', sa.Integer(), sa.ForeignKey('calls.id'), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index('ix_messages_conversation_id', 'messages', ['conversation_id'])
    op.create_table(
        'chat_reads',
        sa.Column('conversation_id', sa.Integer(), sa.ForeignKey('conversations.id'),
                  primary_key=True),
        sa.Column('user_id', sa.String(64), sa.ForeignKey('users.id'), primary_key=True),
        sa.Column('last_read_id', sa.Integer(), nullable=False, server_default='0'),
    )


def downgrade() -> None:
    op.drop_table('chat_reads')
    op.drop_index('ix_messages_conversation_id', 'messages')
    op.drop_table('messages')
    op.drop_table('conversation_people')
    op.drop_index('ix_conversations_member_id', 'conversations')
    op.drop_table('conversations')
