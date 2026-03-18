from fastapi import Depends
from sqlalchemy.orm import Session

from app.auth import AuthUser, get_current_user
from app.db.session import get_db
from app.services import BudgetService


def get_budget_service(
    db: Session = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
) -> BudgetService:
    return BudgetService(db=db, auth_user=user)
