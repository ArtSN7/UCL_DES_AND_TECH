from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

from app.services.calculations import (
    calculate_boring_streak,
    calculate_metrics,
    calculate_safety_snapshot,
    calculate_streak_multiplier,
    calculate_tokens_for_necessity,
)


def _settings(**overrides):
    base = {
        "income": 2500,
        "savings_percent": 20,
        "rent": 800,
        "utilities": 200,
        "subscriptions": 100,
        "weekly_groceries": 80,
        "weekly_transport": 40,
        "weekly_laundry": 20,
        "custom_token_rate": None,
    }
    base.update(overrides)
    return SimpleNamespace(**base)


def _tx(amount: float, days_ago: int, tx_type: str = "necessity"):
    now = datetime.now(UTC)
    return SimpleNamespace(date=now - timedelta(days=days_ago), amount=amount, type=tx_type)


def test_metrics_low_income_non_negative_token_rate():
    metrics = calculate_metrics(
        _settings(income=1200, rent=700, utilities=250, subscriptions=150),
        [_tx(20, 1)],
        streak_multiplier=1.0,
    )
    assert metrics.token_rate >= 0


def test_metrics_with_zero_necesstity_estimate():
    metrics = calculate_metrics(
        _settings(weekly_groceries=0, weekly_transport=0, weekly_laundry=0),
        [],
        streak_multiplier=1.0,
    )
    assert metrics.token_rate == 0


def test_formula_token_rate_is_clamped_to_weekly_cap_shape():
    settings = _settings(
        income=3000,
        savings_percent=20,
        rent=900,
        utilities=200,
        subscriptions=100,
        weekly_groceries=80,
        weekly_transport=40,
        weekly_laundry=20,
        custom_token_rate=None,
    )
    metrics = calculate_metrics(settings, [], streak_multiplier=1.0)
    weekly_ne = float(settings.weekly_groceries + settings.weekly_transport + settings.weekly_laundry)
    if metrics.weekly_cap > 0 and weekly_ne > 0:
        assert metrics.token_rate <= round(metrics.weekly_cap / weekly_ne, 2)


def test_streak_multiplier_capped():
    assert calculate_streak_multiplier(10) == 1.5


def test_necessity_tokens_cap_clipped():
    tokens, cap = calculate_tokens_for_necessity(amount=100, token_rate=2.0, weekly_cap=50, weekly_earned=10)
    assert cap is True
    assert tokens == 40.0


def test_safety_snapshot_states():
    metrics = calculate_metrics(_settings(), [_tx(100, 0)], streak_multiplier=1.0)
    yellow = calculate_safety_snapshot(amount=500, available_tokens=10, metrics=metrics)
    assert yellow["status"] in {"YELLOW", "LOCKED_RISK"}


def test_boring_streak_breaks_on_fun_spend():
    txs = [_tx(10, 0, "necessity"), _tx(5, 2, "fun")]
    streak = calculate_boring_streak(txs, now=datetime.now(UTC))
    assert streak in {0, 1, 2}
