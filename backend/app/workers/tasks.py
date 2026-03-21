from __future__ import annotations

import logging
from datetime import UTC, datetime
from uuid import uuid4

from sqlalchemy import select

from app.auth.jwt import AuthUser
from app.db.session import SessionLocal
from app.models.notification import Notification
from app.models.recurring_rule import RecurringRule
from app.models.transaction import Transaction
from app.models.user_settings import UserSettings
from app.repositories import (
    NotificationRepository,
    RecurringRuleRepository,
    TokenLedgerRepository,
    TransactionRepository,
    UserRuntimeStateRepository,
    UserSettingsRepository,
)
from app.services import BudgetService
from app.services.calculations import (
    calculate_boring_streak,
    calculate_metrics,
    calculate_streak_multiplier,
    calculate_weekly_tokens_earned,
    get_week_start,
)
from app.workers.celery_app import celery_app

logger = logging.getLogger(__name__)


def _all_user_ids() -> list[str]:
    with SessionLocal() as db:
        ids: set[str] = set()
        ids.update(db.scalars(select(UserSettings.user_id)).all())
        ids.update(db.scalars(select(RecurringRule.user_id)).all())
        ids.update(db.scalars(select(Transaction.user_id)).all())
    return sorted(ids)


def _log_summary(job: str, *, processed: int, errors: int, **extra) -> None:
    details = " ".join(f"{key}={value}" for key, value in extra.items())
    logger.info("job=%s processed=%s errors=%s %s", job, processed, errors, details.strip())


@celery_app.task(name="app.workers.tasks.run_subscription_renewal")
def run_subscription_renewal() -> dict:
    processed = 0
    changed_users = 0
    errors = 0
    for user_id in _all_user_ids():
        with SessionLocal() as db:
            try:
                service = BudgetService(db=db, auth_user=AuthUser(user_id=user_id, email=None))
                changed = service._process_due_recurring_charges()
                db.commit()
                processed += 1
                if changed:
                    changed_users += 1
            except Exception:  # noqa: BLE001
                db.rollback()
                errors += 1
                logger.exception("job=subscription_renewal user_id=%s status=error", user_id)

    _log_summary("subscription_renewal", processed=processed, errors=errors, changed_users=changed_users)
    return {"processed": processed, "errors": errors, "changedUsers": changed_users}


@celery_app.task(name="app.workers.tasks.run_daily_streak_recompute")
def run_daily_streak_recompute() -> dict:
    processed = 0
    errors = 0
    for user_id in _all_user_ids():
        with SessionLocal() as db:
            try:
                tx_repo = TransactionRepository(db)
                ledger_repo = TokenLedgerRepository(db)
                runtime_repo = UserRuntimeStateRepository(db)

                txs = tx_repo.list_for_user(user_id)
                ledger = ledger_repo.list_for_user(user_id)

                streak_days = calculate_boring_streak(txs)
                streak_multiplier = calculate_streak_multiplier(streak_days)
                weekly_earned = calculate_weekly_tokens_earned(ledger, get_week_start())

                runtime_repo.update_state(
                    user_id=user_id,
                    boring_streak_days=streak_days,
                    boring_multiplier=streak_multiplier,
                    tokens_earned_this_week=weekly_earned,
                )
                db.commit()
                processed += 1
            except Exception:  # noqa: BLE001
                db.rollback()
                errors += 1
                logger.exception("job=daily_streak_recompute user_id=%s status=error", user_id)

    _log_summary("daily_streak_recompute", processed=processed, errors=errors)
    return {"processed": processed, "errors": errors}


@celery_app.task(name="app.workers.tasks.run_weekly_cap_reset")
def run_weekly_cap_reset() -> dict:
    processed = 0
    errors = 0
    today = datetime.now(UTC).date()
    for user_id in _all_user_ids():
        with SessionLocal() as db:
            try:
                runtime_repo = UserRuntimeStateRepository(db)
                runtime_repo.weekly_reset(user_id, reset_date=today)
                db.commit()
                processed += 1
            except Exception:  # noqa: BLE001
                db.rollback()
                errors += 1
                logger.exception("job=weekly_cap_reset user_id=%s status=error", user_id)

    _log_summary("weekly_cap_reset", processed=processed, errors=errors, reset_date=today.isoformat())
    return {"processed": processed, "errors": errors, "resetDate": today.isoformat()}


@celery_app.task(name="app.workers.tasks.run_safety_monitor")
def run_safety_monitor() -> dict:
    processed = 0
    errors = 0
    transitions = 0
    for user_id in _all_user_ids():
        with SessionLocal() as db:
            try:
                settings_repo = UserSettingsRepository(db)
                tx_repo = TransactionRepository(db)
                recurring_repo = RecurringRuleRepository(db)
                ledger_repo = TokenLedgerRepository(db)
                runtime_repo = UserRuntimeStateRepository(db)
                notification_repo = NotificationRepository(db)

                settings = settings_repo.get(user_id)
                if settings is None:
                    db.commit()
                    processed += 1
                    continue

                txs = tx_repo.list_for_user(user_id)
                ledger = ledger_repo.list_for_user(user_id)
                recurring_rules = recurring_repo.list_for_user(user_id)
                recurring_total = round(
                    sum(float(rule.amount) for rule in recurring_rules if rule.active),
                    2,
                )

                streak_days = calculate_boring_streak(txs)
                streak_multiplier = calculate_streak_multiplier(streak_days)
                metrics = calculate_metrics(
                    settings,
                    txs,
                    streak_multiplier=streak_multiplier,
                    recurring_monthly_total=recurring_total,
                )
                weekly_earned = calculate_weekly_tokens_earned(ledger, get_week_start())

                runtime = runtime_repo.get_or_create(user_id)
                previous_state = runtime.safety_state
                next_state = metrics.safety_state

                runtime_repo.update_state(
                    user_id=user_id,
                    boring_streak_days=streak_days,
                    boring_multiplier=streak_multiplier,
                    safety_state=next_state,
                    tokens_earned_this_week=weekly_earned,
                )

                if previous_state != next_state:
                    transitions += 1
                    notification_repo.add(
                        Notification(
                            id=str(uuid4()),
                            user_id=user_id,
                            type="safety_state_transition",
                            title=f"Safety state changed to {next_state}",
                            message=f"Your safety state changed from {previous_state} to {next_state}.",
                            payload_json={
                                "previousState": previous_state,
                                "nextState": next_state,
                                "moneyLeftMonth": metrics.money_left_month,
                                "disposableIncome": metrics.disposable_income,
                            },
                            is_read=False,
                            read_at=None,
                        )
                    )

                db.commit()
                processed += 1
            except Exception:  # noqa: BLE001
                db.rollback()
                errors += 1
                logger.exception("job=safety_monitor user_id=%s status=error", user_id)

    _log_summary("safety_monitor", processed=processed, errors=errors, transitions=transitions)
    return {"processed": processed, "errors": errors, "transitions": transitions}
