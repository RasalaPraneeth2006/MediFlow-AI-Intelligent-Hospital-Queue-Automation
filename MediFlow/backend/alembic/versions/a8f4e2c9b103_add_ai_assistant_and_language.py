"""add ai assistant tables and patient preferred language

Revision ID: a8f4e2c9b103
Revises: ddbd1e5985ce
Create Date: 2026-12-22 21:55:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "a8f4e2c9b103"
down_revision: Union[str, Sequence[str], None] = "ddbd1e5985ce"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema safely and reversibly."""
    with op.batch_alter_table("patients", schema=None) as batch_op:
        batch_op.add_column(
            sa.Column("preferred_language", sa.String(length=10), server_default="en", nullable=False)
        )

    op.create_table(
        "ai_conversations",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("patient_id", sa.Integer(), nullable=False),
        sa.Column("language", sa.String(length=10), nullable=False, server_default="en"),
        sa.Column("context", sa.JSON(), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(["patient_id"], ["patients.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    with op.batch_alter_table("ai_conversations", schema=None) as batch_op:
        batch_op.create_index(batch_op.f("ix_ai_conversations_patient_id"), ["patient_id"], unique=False)
        batch_op.create_index(batch_op.f("ix_ai_conversations_is_active"), ["is_active"], unique=False)

    op.create_table(
        "ai_messages",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("conversation_id", sa.Integer(), nullable=False),
        sa.Column("patient_id", sa.Integer(), nullable=False),
        sa.Column("role", sa.String(length=15), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("intent", sa.String(length=50), nullable=True),
        sa.Column("is_emergency", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("counts_towards_limit", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("meta", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(["conversation_id"], ["ai_conversations.id"]),
        sa.ForeignKeyConstraint(["patient_id"], ["patients.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    with op.batch_alter_table("ai_messages", schema=None) as batch_op:
        batch_op.create_index(batch_op.f("ix_ai_messages_conversation_id"), ["conversation_id"], unique=False)
        batch_op.create_index(batch_op.f("ix_ai_messages_patient_id"), ["patient_id"], unique=False)
        batch_op.create_index(batch_op.f("ix_ai_messages_created_at"), ["created_at"], unique=False)


def downgrade() -> None:
    """Revert schema changes cleanly."""
    with op.batch_alter_table("ai_messages", schema=None) as batch_op:
        batch_op.drop_index(batch_op.f("ix_ai_messages_created_at"))
        batch_op.drop_index(batch_op.f("ix_ai_messages_patient_id"))
        batch_op.drop_index(batch_op.f("ix_ai_messages_conversation_id"))
    op.drop_table("ai_messages")

    with op.batch_alter_table("ai_conversations", schema=None) as batch_op:
        batch_op.drop_index(batch_op.f("ix_ai_conversations_is_active"))
        batch_op.drop_index(batch_op.f("ix_ai_conversations_patient_id"))
    op.drop_table("ai_conversations")

    with op.batch_alter_table("patients", schema=None) as batch_op:
        batch_op.drop_column("preferred_language")
