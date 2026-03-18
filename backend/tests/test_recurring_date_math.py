from datetime import date

from app.auth.jwt import AuthUser
from app.services.budget import BudgetService


def test_due_day_rolls_to_month_end_for_short_month(db_session):
    assert BudgetService._due_date_for_month(2026, 2, 31) == date(2026, 2, 28)
    assert BudgetService._due_date_for_month(2028, 2, 31) == date(2028, 2, 29)


def test_next_month_due_preserves_policy(db_session):
    service = BudgetService(db=db_session, auth_user=AuthUser(user_id="user_a", email="user_a@example.com"))
    assert service._next_month_due(date(2026, 1, 31), 31) == date(2026, 2, 28)
