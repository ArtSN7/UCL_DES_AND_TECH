from datetime import UTC, date, datetime
from uuid import uuid4

from sqlalchemy import select
from sqlalchemy.orm import sessionmaker

from app.models.notification import Notification
from app.models.recurring_rule import RecurringRule
from app.models.transaction import Transaction
from app.models.user_runtime_state import UserRuntimeState
from app.models.user_settings import UserSettings
from app.workers import tasks


def _patch_sessionlocal(monkeypatch, db_session):
    testing_session_local = sessionmaker(
        bind=db_session.bind,
        autoflush=False,
        autocommit=False,
        expire_on_commit=False,
    )
    monkeypatch.setattr(tasks, "SessionLocal", testing_session_local)


def _add_settings(db_session, user_id: str):
    db_session.add(
        UserSettings(
            user_id=user_id,
            income=3000,
            savings_percent=20,
            rent=800,
            utilities=100,
            subscriptions=50,
            weekly_groceries=80,
            weekly_transport=40,
            weekly_laundry=20,
            custom_token_rate=None,
        )
    )
    db_session.commit()


def test_weekly_reset_updates_runtime_state(monkeypatch, db_session):
    _patch_sessionlocal(monkeypatch, db_session)
    _add_settings(db_session, "user_a")
    db_session.add(
        UserRuntimeState(
            user_id="user_a",
            boring_streak_days=3,
            boring_multiplier=1.3,
            safety_state="GREEN",
            tokens_earned_this_week=42.5,
            week_cap_reset_date=None,
        )
    )
    db_session.commit()

    result = tasks.run_weekly_cap_reset()
    runtime = db_session.get(UserRuntimeState, "user_a")

    assert result["processed"] >= 1
    assert runtime is not None
    assert float(runtime.tokens_earned_this_week) == 0.0
    assert runtime.week_cap_reset_date == datetime.now(UTC).date()


def test_safety_monitor_creates_notification_on_transition(monkeypatch, db_session):
    _patch_sessionlocal(monkeypatch, db_session)
    _add_settings(db_session, "user_a")
    db_session.add(
        UserRuntimeState(
            user_id="user_a",
            boring_streak_days=0,
            boring_multiplier=1.0,
            safety_state="LOCKED_RISK",
            tokens_earned_this_week=0.0,
            week_cap_reset_date=None,
        )
    )
    db_session.commit()

    result = tasks.run_safety_monitor()
    runtime = db_session.get(UserRuntimeState, "user_a")
    notifications = db_session.scalars(select(Notification).where(Notification.user_id == "user_a")).all()

    assert result["processed"] >= 1
    assert result["transitions"] >= 1
    assert runtime is not None
    assert runtime.safety_state == "GREEN"
    assert len(notifications) >= 1


def test_subscription_renewal_is_idempotent(monkeypatch, db_session):
    _patch_sessionlocal(monkeypatch, db_session)
    today = date.today()
    db_session.add(
        RecurringRule(
            id=str(uuid4()),
            user_id="user_a",
            name="Spotify",
            category="subscription",
            amount=9.99,
            frequency="monthly",
            due_day=today.day,
            start_date=today,
            next_due_date=today,
            active=True,
        )
    )
    db_session.commit()

    first = tasks.run_subscription_renewal()
    second = tasks.run_subscription_renewal()

    txs = db_session.scalars(
        select(Transaction).where(
            Transaction.user_id == "user_a",
            Transaction.type == "fixed_recurring",
        )
    ).all()

    assert first["processed"] >= 1
    assert second["processed"] >= 1
    assert len(txs) == 1


def test_daily_streak_recompute_updates_runtime(monkeypatch, db_session):
    _patch_sessionlocal(monkeypatch, db_session)
    _add_settings(db_session, "user_a")

    db_session.add(
        Transaction(
            id=str(uuid4()),
            user_id="user_a",
            date=datetime.now(UTC),
            type="necessity",
            category="groceries",
            amount=10,
            note="test",
            override=False,
        )
    )
    db_session.commit()

    result = tasks.run_daily_streak_recompute()
    runtime = db_session.get(UserRuntimeState, "user_a")

    assert result["processed"] >= 1
    assert runtime is not None
    assert runtime.boring_streak_days >= 1
    assert float(runtime.boring_multiplier) >= 1.0


def test_safety_monitor_continues_after_single_user_failure(monkeypatch, db_session):
    _patch_sessionlocal(monkeypatch, db_session)
    _add_settings(db_session, "user_a")
    _add_settings(db_session, "user_b")

    original_calculate_metrics = tasks.calculate_metrics

    def _flaky_calculate_metrics(settings, txs, *, streak_multiplier):
        if settings.user_id == "user_a":
            raise RuntimeError("forced failure")
        return original_calculate_metrics(settings, txs, streak_multiplier=streak_multiplier)

    monkeypatch.setattr(tasks, "calculate_metrics", _flaky_calculate_metrics)

    result = tasks.run_safety_monitor()

    runtime_a = db_session.get(UserRuntimeState, "user_a")
    runtime_b = db_session.get(UserRuntimeState, "user_b")

    assert result["errors"] == 1
    assert result["processed"] >= 1
    assert runtime_a is None
    assert runtime_b is not None
