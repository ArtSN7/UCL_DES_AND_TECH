"""add fixed recurring and recurring rules

Revision ID: 20260318_02
Revises: 20260318_01
Create Date: 2026-03-18
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


# revision identifiers, used by Alembic.
revision: str = "20260318_02"
down_revision: Union[str, Sequence[str], None] = "20260318_01"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


TRANSACTION_CATEGORY_VALUES = (
    "groceries",
    "transport",
    "laundry",
    "other_necessity",
    "rent",
    "utilities",
    "subscription",
    "insurance",
    "other_fixed",
    "shopping",
    "eating_out",
    "entertainment",
    "other_fun",
)

FIXED_RECURRING_CATEGORY_VALUES = (
    "rent",
    "utilities",
    "subscription",
    "insurance",
    "other_fixed",
)


def _enum_values_sql(values: tuple[str, ...]) -> str:
    return ", ".join(f"'{value}'" for value in values)


def upgrade() -> None:
    bind = op.get_bind()
    is_postgres = bind.dialect.name == "postgresql"

    if is_postgres:
        op.execute("ALTER TYPE transaction_type ADD VALUE IF NOT EXISTS 'fixed_recurring'")

        op.execute(
            sa.text(
                f"""
                DO $$
                BEGIN
                    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'transaction_category') THEN
                        CREATE TYPE transaction_category AS ENUM ({_enum_values_sql(TRANSACTION_CATEGORY_VALUES)});
                    END IF;
                END
                $$;
                """
            )
        )

        # Convert old string categories into enum-backed category values.
        op.alter_column(
            "transactions",
            "category",
            type_=postgresql.ENUM(*TRANSACTION_CATEGORY_VALUES, name="transaction_category", create_type=False),
            postgresql_using=(
                "CASE "
                "WHEN category IN ('groceries','transport','laundry','other_necessity',"
                "'rent','utilities','subscription','insurance','other_fixed',"
                "'shopping','eating_out','entertainment','other_fun') "
                "THEN category::transaction_category "
                "WHEN category = 'other' THEN 'other_necessity'::transaction_category "
                "ELSE 'other_fun'::transaction_category "
                "END"
            ),
            existing_type=sa.String(length=64),
        )

        op.execute(
            sa.text(
                f"""
                DO $$
                BEGIN
                    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'recurring_category') THEN
                        CREATE TYPE recurring_category AS ENUM ({_enum_values_sql(FIXED_RECURRING_CATEGORY_VALUES)});
                    END IF;
                END
                $$;
                """
            )
        )
        op.execute(
            sa.text(
                """
                DO $$
                BEGIN
                    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'recurring_frequency') THEN
                        CREATE TYPE recurring_frequency AS ENUM ('monthly');
                    END IF;
                END
                $$;
                """
            )
        )

    recurring_category_col: sa.TypeEngine
    recurring_frequency_col: sa.TypeEngine

    if is_postgres:
        recurring_category_col = postgresql.ENUM(
            *FIXED_RECURRING_CATEGORY_VALUES,
            name="recurring_category",
            create_type=False,
        )
        recurring_frequency_col = postgresql.ENUM(
            "monthly",
            name="recurring_frequency",
            create_type=False,
        )
    else:
        recurring_category_col = sa.String(length=32)
        recurring_frequency_col = sa.String(length=16)

    op.create_table(
        "recurring_rules",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("user_id", sa.String(length=255), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("category", recurring_category_col, nullable=False),
        sa.Column("amount", sa.Numeric(12, 2), nullable=False),
        sa.Column("frequency", recurring_frequency_col, nullable=False),
        sa.Column("due_day", sa.Integer(), nullable=False),
        sa.Column("start_date", sa.Date(), nullable=False),
        sa.Column("next_due_date", sa.Date(), nullable=False),
        sa.Column("active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )

    op.create_index("ix_recurring_rules_user_id", "recurring_rules", ["user_id"], unique=False)
    op.create_index("ix_recurring_rules_next_due_date", "recurring_rules", ["next_due_date"], unique=False)
    op.create_index("ix_recurring_rules_user_next_due", "recurring_rules", ["user_id", "next_due_date"], unique=False)

    op.add_column("transactions", sa.Column("recurring_rule_id", sa.String(length=36), nullable=True))
    op.add_column("transactions", sa.Column("charge_cycle_date", sa.Date(), nullable=True))

    op.create_foreign_key(
        "fk_transactions_recurring_rule_id",
        "transactions",
        "recurring_rules",
        ["recurring_rule_id"],
        ["id"],
        ondelete="SET NULL",
    )
    op.create_unique_constraint(
        "uq_transactions_user_rule_cycle",
        "transactions",
        ["user_id", "recurring_rule_id", "charge_cycle_date"],
    )
    op.create_index("ix_transactions_user_type_date", "transactions", ["user_id", "type", "date"], unique=False)


def downgrade() -> None:
    bind = op.get_bind()
    is_postgres = bind.dialect.name == "postgresql"

    op.drop_index("ix_transactions_user_type_date", table_name="transactions")
    op.drop_constraint("uq_transactions_user_rule_cycle", "transactions", type_="unique")
    op.drop_constraint("fk_transactions_recurring_rule_id", "transactions", type_="foreignkey")
    op.drop_column("transactions", "charge_cycle_date")
    op.drop_column("transactions", "recurring_rule_id")

    op.drop_index("ix_recurring_rules_user_next_due", table_name="recurring_rules")
    op.drop_index("ix_recurring_rules_next_due_date", table_name="recurring_rules")
    op.drop_index("ix_recurring_rules_user_id", table_name="recurring_rules")
    op.drop_table("recurring_rules")

    if is_postgres:
        op.alter_column(
            "transactions",
            "category",
            type_=sa.String(length=64),
            postgresql_using="category::text",
        )

        op.execute("DROP TYPE IF EXISTS recurring_frequency")
        op.execute("DROP TYPE IF EXISTS recurring_category")
        op.execute("DROP TYPE IF EXISTS transaction_category")

        # Recreate the original enum without fixed_recurring.
        op.execute("ALTER TABLE transactions ALTER COLUMN type TYPE text")
        op.execute("DROP TYPE IF EXISTS transaction_type")
        op.execute("CREATE TYPE transaction_type AS ENUM ('necessity', 'fun')")
        op.execute(
            """
            ALTER TABLE transactions
            ALTER COLUMN type TYPE transaction_type
            USING (
                CASE
                    WHEN type = 'fixed_recurring' THEN 'necessity'
                    ELSE type
                END
            )::transaction_type
            """
        )
