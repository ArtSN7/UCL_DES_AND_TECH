from datetime import datetime

from sqlalchemy import DateTime, Numeric, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class UserSettings(Base):
    __tablename__ = "user_settings"

    user_id: Mapped[str] = mapped_column(String(255), primary_key=True)

    income: Mapped[float] = mapped_column(Numeric(12, 2), nullable=False)
    savings_percent: Mapped[float] = mapped_column(Numeric(5, 2), nullable=False)

    rent: Mapped[float] = mapped_column(Numeric(12, 2), nullable=False)
    utilities: Mapped[float] = mapped_column(Numeric(12, 2), nullable=False)
    subscriptions: Mapped[float] = mapped_column(Numeric(12, 2), nullable=False)

    weekly_groceries: Mapped[float] = mapped_column(Numeric(12, 2), nullable=False)
    weekly_transport: Mapped[float] = mapped_column(Numeric(12, 2), nullable=False)
    weekly_laundry: Mapped[float] = mapped_column(Numeric(12, 2), nullable=False)

    custom_token_rate: Mapped[float | None] = mapped_column(Numeric(12, 4), nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )
