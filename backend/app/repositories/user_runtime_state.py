from datetime import date

from sqlalchemy.orm import Session

from app.models.user_runtime_state import UserRuntimeState


class UserRuntimeStateRepository:
    def __init__(self, db: Session):
        self.db = db

    def get(self, user_id: str) -> UserRuntimeState | None:
        return self.db.get(UserRuntimeState, user_id)

    def get_or_create(self, user_id: str) -> UserRuntimeState:
        instance = self.get(user_id)
        if instance is None:
            instance = UserRuntimeState(
                user_id=user_id,
                boring_streak_days=0,
                boring_multiplier=1.0,
                safety_state="GREEN",
                tokens_earned_this_week=0.0,
                week_cap_reset_date=None,
            )
            self.db.add(instance)
            self.db.flush()
        return instance

    def update_state(
        self,
        *,
        user_id: str,
        boring_streak_days: int | None = None,
        boring_multiplier: float | None = None,
        safety_state: str | None = None,
        tokens_earned_this_week: float | None = None,
        week_cap_reset_date: date | None = None,
    ) -> UserRuntimeState:
        instance = self.get_or_create(user_id)
        if boring_streak_days is not None:
            instance.boring_streak_days = boring_streak_days
        if boring_multiplier is not None:
            instance.boring_multiplier = boring_multiplier
        if safety_state is not None:
            instance.safety_state = safety_state
        if tokens_earned_this_week is not None:
            instance.tokens_earned_this_week = tokens_earned_this_week
        if week_cap_reset_date is not None:
            instance.week_cap_reset_date = week_cap_reset_date
        self.db.flush()
        return instance

    def weekly_reset(self, user_id: str, *, reset_date: date) -> UserRuntimeState:
        instance = self.get_or_create(user_id)
        instance.tokens_earned_this_week = 0.0
        instance.week_cap_reset_date = reset_date
        self.db.flush()
        return instance

    def delete_for_user(self, user_id: str) -> None:
        instance = self.get(user_id)
        if instance is not None:
            self.db.delete(instance)
            self.db.flush()
