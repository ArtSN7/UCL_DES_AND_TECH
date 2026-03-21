from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from app.models.token_ledger import TokenLedger
from app.models.transaction import Transaction
from app.models.user_settings import UserSettings

WEEKS_PER_MONTH = 4.33


@dataclass
class DerivedMetrics:
    disposable_income: float
    token_rate: float
    weekly_cap: float
    monthly_necessity_estimate: float
    savings_amount: float
    total_fixed_costs: float
    money_left_month: float
    safety_state: str


def round2(value: float) -> float:
    return round(float(value), 2)


def normalize_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=UTC)
    return dt.astimezone(UTC)


def get_week_start(now: datetime | None = None) -> datetime:
    current = now or datetime.now(UTC)
    current = current.astimezone(UTC)
    weekday = current.weekday()  # Monday = 0
    monday = current - timedelta(days=weekday)
    return datetime(monday.year, monday.month, monday.day, tzinfo=UTC)


def calculate_boring_streak(transactions: list[Transaction], now: datetime | None = None) -> int:
    if not transactions:
        return 0

    current = (now or datetime.now(UTC)).date()
    min_date = min(normalize_utc(tx.date).date() for tx in transactions)
    fun_dates = {normalize_utc(tx.date).date() for tx in transactions if tx.type == "fun"}

    streak = 0
    cursor = current
    for _ in range(365):
        if cursor < min_date:
            break
        if cursor in fun_dates:
            break
        streak += 1
        cursor -= timedelta(days=1)

    return streak


def calculate_streak_multiplier(streak: int) -> float:
    return min(1.5, 1 + streak * 0.1)


def calculate_metrics(
    settings: UserSettings,
    transactions: list[Transaction],
    *,
    streak_multiplier: float,
    recurring_monthly_total: float = 0.0,
    now: datetime | None = None,
) -> DerivedMetrics:
    income = float(settings.income)
    savings_percent = float(settings.savings_percent)

    savings_amount = income * (savings_percent / 100)
    total_fixed_costs = (
        float(settings.rent)
        + float(settings.utilities)
        + float(settings.subscriptions)
        + max(0.0, float(recurring_monthly_total))
    )

    weekly_ne = float(settings.weekly_groceries) + float(settings.weekly_transport) + float(settings.weekly_laundry)
    monthly_ne = weekly_ne * WEEKS_PER_MONTH

    disposable_income = income - (savings_amount + total_fixed_costs)
    weekly_cap = max(0.0, (disposable_income - monthly_ne) / 4)

    if settings.custom_token_rate is not None:
        token_rate = max(0.0, float(settings.custom_token_rate) * streak_multiplier)
    else:
        if monthly_ne <= 0:
            token_rate = 0.0
        else:
            token_rate = max(0.0, (disposable_income * (disposable_income - monthly_ne) / monthly_ne) * 0.66 * streak_multiplier)
            # Keep report formula as base, but clamp effective rate so a full planned
            # weekly necessity spend maps to at most the weekly cap.
            if weekly_ne > 0 and weekly_cap > 0:
                token_rate = min(token_rate, weekly_cap / weekly_ne)

    now_dt = now or datetime.now(UTC)
    month_start = datetime(now_dt.year, now_dt.month, 1, tzinfo=UTC)
    spent_this_month = sum(float(tx.amount) for tx in transactions if normalize_utc(tx.date) >= month_start)
    money_left_month = max(0.0, disposable_income - spent_this_month)

    safety_state = calculate_safety_state(money_left_month, disposable_income)

    return DerivedMetrics(
        disposable_income=round2(disposable_income),
        token_rate=round2(token_rate),
        weekly_cap=round2(weekly_cap),
        monthly_necessity_estimate=round2(monthly_ne),
        savings_amount=round2(savings_amount),
        total_fixed_costs=round2(total_fixed_costs),
        money_left_month=round2(money_left_month),
        safety_state=safety_state,
    )


def calculate_safety_state(money_left: float, disposable_income: float) -> str:
    if disposable_income <= 0:
        return "LOCKED_RISK"
    ratio = money_left / disposable_income
    if ratio > 0.3:
        return "GREEN"
    if ratio > 0.1:
        return "YELLOW"
    return "LOCKED_RISK"


def calculate_available_tokens(ledger: list[TokenLedger]) -> float:
    earned = sum(float(entry.tokens_delta) for entry in ledger if float(entry.tokens_delta) > 0)
    spent = sum(abs(float(entry.tokens_delta)) for entry in ledger if float(entry.tokens_delta) < 0)
    return round2(max(0.0, earned - spent))


def calculate_weekly_tokens_earned(ledger: list[TokenLedger], week_start: datetime) -> float:
    total = sum(
        float(entry.tokens_delta)
        for entry in ledger
        if normalize_utc(entry.date) >= week_start and float(entry.tokens_delta) > 0
    )
    return round2(total)


def calculate_weekly_necessity_spend_by_category(transactions: list[Transaction], week_start: datetime) -> dict[str, float]:
    by_category: dict[str, float] = defaultdict(float)
    for tx in transactions:
        if tx.type != "necessity":
            continue
        if normalize_utc(tx.date) < week_start:
            continue
        by_category[tx.category] += float(tx.amount)
    return dict(by_category)


def weekly_necessity_budget_for_category(settings: UserSettings, category: str) -> float:
    if category == "groceries":
        return float(settings.weekly_groceries)
    if category == "transport":
        return float(settings.weekly_transport)
    if category == "laundry":
        return float(settings.weekly_laundry)
    if category == "other_necessity":
        # No setup slider exists for this bucket; keep earn budget at 0 to avoid token farming.
        return 0.0
    return 0.0


def calculate_necessity_eligible_amount(amount: float, category_budget: float, category_spent_before: float) -> tuple[float, bool]:
    remaining_budget = max(0.0, category_budget - category_spent_before)
    eligible = min(amount, remaining_budget)
    blocked = eligible <= 0
    return round2(max(0.0, eligible)), blocked


def calculate_tokens_for_necessity(amount: float, token_rate: float, weekly_cap: float, weekly_earned: float) -> tuple[float, bool]:
    raw_tokens = amount * token_rate
    remaining = max(0.0, weekly_cap - weekly_earned)
    capped = raw_tokens > remaining
    return round2(min(raw_tokens, remaining)), capped


def calculate_token_cost_for_fun(amount: float) -> float:
    return round2(amount)


def calculate_safety_snapshot(amount: float, available_tokens: float, metrics: DerivedMetrics) -> dict:
    token_cost = calculate_token_cost_for_fun(amount)
    exceeds_tokens = token_cost > available_tokens

    projected_money_left = metrics.money_left_month - amount
    projected_savings_impact = round2(abs(projected_money_left) if projected_money_left < 0 else 0.0)

    if exceeds_tokens and projected_savings_impact > 0:
        return {
            "status": "LOCKED_RISK",
            "reason": "Exceeds tokens and impacts savings",
            "projectedSavingsImpact": projected_savings_impact,
        }

    if exceeds_tokens or projected_savings_impact > 0:
        reason = "Exceeds available Fun Tokens" if exceeds_tokens else "Impacts monthly savings"
        return {
            "status": "YELLOW",
            "reason": reason,
            "projectedSavingsImpact": projected_savings_impact,
        }

    return {
        "status": "GREEN",
        "reason": "Within budget",
        "projectedSavingsImpact": 0.0,
    }


def category_totals(transactions: list[Transaction]) -> list[tuple[str, float]]:
    aggregate: dict[str, float] = defaultdict(float)
    for tx in transactions:
        aggregate[tx.category] += float(tx.amount)

    return [(category, round2(amount)) for category, amount in sorted(aggregate.items())]
