"""initial schema

Revision ID: 20260318_01
Revises:
Create Date: 2026-03-18
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "20260318_01"
down_revision: Union[str, Sequence[str], None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


transaction_type = sa.Enum("necessity", "fun", name="transaction_type")


def upgrade() -> None:
    op.create_table(
        "user_settings",
        sa.Column("user_id", sa.String(length=255), primary_key=True),
        sa.Column("income", sa.Numeric(12, 2), nullable=False),
        sa.Column("savings_percent", sa.Numeric(5, 2), nullable=False),
        sa.Column("rent", sa.Numeric(12, 2), nullable=False),
        sa.Column("utilities", sa.Numeric(12, 2), nullable=False),
        sa.Column("subscriptions", sa.Numeric(12, 2), nullable=False),
        sa.Column("weekly_groceries", sa.Numeric(12, 2), nullable=False),
        sa.Column("weekly_transport", sa.Numeric(12, 2), nullable=False),
        sa.Column("weekly_laundry", sa.Numeric(12, 2), nullable=False),
        sa.Column("custom_token_rate", sa.Numeric(12, 4), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )

    op.create_table(
        "transactions",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("user_id", sa.String(length=255), nullable=False),
        sa.Column("date", sa.DateTime(timezone=True), nullable=False),
        sa.Column("type", transaction_type, nullable=False),
        sa.Column("category", sa.String(length=64), nullable=False),
        sa.Column("amount", sa.Numeric(12, 2), nullable=False),
        sa.Column("note", sa.Text(), nullable=False, server_default=""),
        sa.Column("override", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_transactions_user_id", "transactions", ["user_id"], unique=False)
    op.create_index("ix_transactions_date", "transactions", ["date"], unique=False)
    op.create_index("ix_transactions_user_date", "transactions", ["user_id", "date"], unique=False)

    op.create_table(
        "token_ledger",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("transaction_id", sa.String(length=36), sa.ForeignKey("transactions.id", ondelete="CASCADE"), nullable=False),
        sa.Column("user_id", sa.String(length=255), nullable=False),
        sa.Column("tokens_delta", sa.Numeric(12, 2), nullable=False),
        sa.Column("reason", sa.String(length=64), nullable=False),
        sa.Column("cap_clipped", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("date", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("transaction_id", name="uq_token_ledger_transaction_id"),
    )
    op.create_index("ix_token_ledger_user_id", "token_ledger", ["user_id"], unique=False)
    op.create_index("ix_token_ledger_date", "token_ledger", ["date"], unique=False)
    op.create_index("ix_token_ledger_user_date", "token_ledger", ["user_id", "date"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_token_ledger_user_date", table_name="token_ledger")
    op.drop_index("ix_token_ledger_date", table_name="token_ledger")
    op.drop_index("ix_token_ledger_user_id", table_name="token_ledger")
    op.drop_table("token_ledger")

    op.drop_index("ix_transactions_user_date", table_name="transactions")
    op.drop_index("ix_transactions_date", table_name="transactions")
    op.drop_index("ix_transactions_user_id", table_name="transactions")
    op.drop_table("transactions")

    op.drop_table("user_settings")
    transaction_type.drop(op.get_bind(), checkfirst=True)
