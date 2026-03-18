from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.user_settings import UserSettings
from app.schemas.setup import SetupDTO


class UserSettingsRepository:
    def __init__(self, db: Session):
        self.db = db

    def get(self, user_id: str) -> UserSettings | None:
        return self.db.get(UserSettings, user_id)

    def upsert(self, user_id: str, payload: SetupDTO) -> UserSettings:
        instance = self.get(user_id)
        if instance is None:
            instance = UserSettings(user_id=user_id)
            self.db.add(instance)

        instance.income = payload.income
        instance.savings_percent = payload.savingsPercent
        instance.rent = payload.fixedCosts.rent
        instance.utilities = payload.fixedCosts.utilities
        instance.subscriptions = payload.fixedCosts.subscriptions
        instance.weekly_groceries = payload.weeklyNecessities.groceries
        instance.weekly_transport = payload.weeklyNecessities.transport
        instance.weekly_laundry = payload.weeklyNecessities.laundry
        instance.custom_token_rate = payload.customTokenRate

        self.db.flush()
        return instance

    def list_user_ids(self) -> list[str]:
        stmt = select(UserSettings.user_id).order_by(UserSettings.user_id.asc())
        return [row[0] for row in self.db.execute(stmt).all()]
