from datetime import date, datetime

from sqlalchemy import Date, DateTime, Enum, Numeric, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class UserRuntimeState(Base):
    __tablename__ = "user_runtime_state"

    user_id: Mapped[str] = mapped_column(String(255), primary_key=True)
    boring_streak_days: Mapped[int] = mapped_column(nullable=False, default=0)
    boring_multiplier: Mapped[float] = mapped_column(Numeric(5, 2), nullable=False, default=1.0)
    safety_state: Mapped[str] = mapped_column(
        Enum("GREEN", "YELLOW", "LOCKED_RISK", name="safety_state"),
        nullable=False,
        default="GREEN",
    )
    tokens_earned_this_week: Mapped[float] = mapped_column(Numeric(12, 2), nullable=False, default=0.0)
    week_cap_reset_date: Mapped[date | None] = mapped_column(Date, nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )
