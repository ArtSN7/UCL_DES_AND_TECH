from datetime import date

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.recurring_rule import RecurringRule


class RecurringRuleRepository:
    def __init__(self, db: Session):
        self.db = db

    def list_for_user(self, user_id: str) -> list[RecurringRule]:
        stmt = select(RecurringRule).where(RecurringRule.user_id == user_id).order_by(RecurringRule.created_at.desc())
        return list(self.db.scalars(stmt).all())

    def get(self, user_id: str, rule_id: str) -> RecurringRule | None:
        stmt = select(RecurringRule).where(RecurringRule.user_id == user_id, RecurringRule.id == rule_id)
        return self.db.scalar(stmt)

    def list_due_for_user(self, user_id: str, today: date) -> list[RecurringRule]:
        stmt = (
            select(RecurringRule)
            .where(
                RecurringRule.user_id == user_id,
                RecurringRule.active.is_(True),
                RecurringRule.next_due_date <= today,
            )
            .order_by(RecurringRule.next_due_date.asc())
        )
        return list(self.db.scalars(stmt).all())

    def add(self, rule: RecurringRule) -> RecurringRule:
        self.db.add(rule)
        self.db.flush()
        return rule

    def delete(self, rule: RecurringRule) -> None:
        self.db.delete(rule)
