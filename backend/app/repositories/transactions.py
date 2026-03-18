from datetime import date

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.transaction import Transaction


class TransactionRepository:
    def __init__(self, db: Session):
        self.db = db

    def list_for_user(self, user_id: str) -> list[Transaction]:
        stmt = select(Transaction).where(Transaction.user_id == user_id).order_by(Transaction.date.desc())
        return list(self.db.scalars(stmt).all())

    def get(self, user_id: str, tx_id: str) -> Transaction | None:
        stmt = select(Transaction).where(Transaction.user_id == user_id, Transaction.id == tx_id)
        return self.db.scalar(stmt)

    def add(self, tx: Transaction) -> Transaction:
        self.db.add(tx)
        self.db.flush()
        return tx

    def get_by_rule_cycle(self, user_id: str, rule_id: str, charge_cycle_date: date) -> Transaction | None:
        stmt = select(Transaction).where(
            Transaction.user_id == user_id,
            Transaction.recurring_rule_id == rule_id,
            Transaction.charge_cycle_date == charge_cycle_date,
        )
        return self.db.scalar(stmt)

    def delete(self, tx: Transaction) -> None:
        self.db.delete(tx)
