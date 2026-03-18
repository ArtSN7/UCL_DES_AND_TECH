from datetime import date, datetime

from sqlalchemy import (
    Boolean,
    Date,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.constants import TRANSACTION_CATEGORY_VALUES, TRANSACTION_TYPE_VALUES
from app.db.base import Base


class Transaction(Base):
    __tablename__ = "transactions"
    __table_args__ = (
        UniqueConstraint("user_id", "recurring_rule_id", "charge_cycle_date", name="uq_transactions_user_rule_cycle"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    user_id: Mapped[str] = mapped_column(String(255), nullable=False, index=True)

    date: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, index=True)
    type: Mapped[str] = mapped_column(Enum(*TRANSACTION_TYPE_VALUES, name="transaction_type"), nullable=False)
    category: Mapped[str] = mapped_column(Enum(*TRANSACTION_CATEGORY_VALUES, name="transaction_category"), nullable=False)
    amount: Mapped[float] = mapped_column(Numeric(12, 2), nullable=False)
    note: Mapped[str] = mapped_column(Text, nullable=False, default="")
    override: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    recurring_rule_id: Mapped[str | None] = mapped_column(
        String(36),
        ForeignKey("recurring_rules.id", ondelete="SET NULL"),
        nullable=True,
    )
    charge_cycle_date: Mapped[date | None] = mapped_column(Date, nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )


Index("ix_transactions_user_date", Transaction.user_id, Transaction.date)
Index("ix_transactions_user_type_date", Transaction.user_id, Transaction.type, Transaction.date)
