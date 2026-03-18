from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.token_ledger import TokenLedger


class TokenLedgerRepository:
    def __init__(self, db: Session):
        self.db = db

    def list_for_user(self, user_id: str) -> list[TokenLedger]:
        stmt = select(TokenLedger).where(TokenLedger.user_id == user_id).order_by(TokenLedger.date.desc())
        return list(self.db.scalars(stmt).all())

    def get_by_transaction(self, user_id: str, transaction_id: str) -> TokenLedger | None:
        stmt = select(TokenLedger).where(TokenLedger.user_id == user_id, TokenLedger.transaction_id == transaction_id)
        return self.db.scalar(stmt)

    def upsert_for_transaction(
        self,
        *,
        user_id: str,
        transaction_id: str,
        tokens_delta: float,
        reason: str,
        cap_clipped: bool,
        date,
    ) -> TokenLedger:
        row = self.get_by_transaction(user_id, transaction_id)
        if row is None:
            row = TokenLedger(transaction_id=transaction_id, user_id=user_id)
            self.db.add(row)

        row.tokens_delta = tokens_delta
        row.reason = reason
        row.cap_clipped = cap_clipped
        row.date = date
        self.db.flush()
        return row

    def delete_for_transaction(self, user_id: str, transaction_id: str) -> None:
        row = self.get_by_transaction(user_id, transaction_id)
        if row:
            self.db.delete(row)
