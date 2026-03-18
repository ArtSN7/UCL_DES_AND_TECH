"""add runtime state and notifications tables

Revision ID: 20260318_03
Revises: 20260318_02
Create Date: 2026-03-18
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


# revision identifiers, used by Alembic.
revision: str = "20260318_03"
down_revision: Union[str, Sequence[str], None] = "20260318_02"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    is_postgres = bind.dialect.name == "postgresql"

    if is_postgres:
        op.execute(
            """
            DO $$
            BEGIN
                IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'safety_state') THEN
                    CREATE TYPE safety_state AS ENUM ('GREEN', 'YELLOW', 'LOCKED_RISK');
                END IF;
            END
            $$;
            """
        )
        safety_state_type: sa.TypeEngine = postgresql.ENUM(
            "GREEN",
            "YELLOW",
            "LOCKED_RISK",
            name="safety_state",
            create_type=False,
        )
    else:
        safety_state_type = sa.String(length=32)

    op.create_table(
        "user_runtime_state",
        sa.Column("user_id", sa.String(length=255), nullable=False),
        sa.Column("boring_streak_days", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("boring_multiplier", sa.Numeric(5, 2), nullable=False, server_default="1.0"),
        sa.Column("safety_state", safety_state_type, nullable=False, server_default="GREEN"),
        sa.Column("tokens_earned_this_week", sa.Numeric(12, 2), nullable=False, server_default="0"),
        sa.Column("week_cap_reset_date", sa.Date(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint("user_id"),
    )
    op.create_index("ix_user_runtime_state_user_id", "user_runtime_state", ["user_id"], unique=False)

    op.create_table(
        "notifications",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("user_id", sa.String(length=255), nullable=False),
        sa.Column("type", sa.String(length=64), nullable=False),
        sa.Column("title", sa.String(length=140), nullable=False),
        sa.Column("message", sa.Text(), nullable=False),
        sa.Column("payload_json", sa.JSON(), nullable=True),
        sa.Column("is_read", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("read_at", sa.DateTime(timezone=True), nullable=True),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_notifications_user_id", "notifications", ["user_id"], unique=False)
    op.create_index(
        "ix_notifications_user_is_read_created",
        "notifications",
        ["user_id", "is_read", "created_at"],
        unique=False,
    )


def downgrade() -> None:
    bind = op.get_bind()
    is_postgres = bind.dialect.name == "postgresql"

    op.drop_index("ix_notifications_user_is_read_created", table_name="notifications")
    op.drop_index("ix_notifications_user_id", table_name="notifications")
    op.drop_table("notifications")

    op.drop_index("ix_user_runtime_state_user_id", table_name="user_runtime_state")
    op.drop_table("user_runtime_state")

    if is_postgres:
        op.execute("DROP TYPE IF EXISTS safety_state")
