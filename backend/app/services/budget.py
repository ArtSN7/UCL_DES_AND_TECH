from __future__ import annotations

import csv
import io
from calendar import monthrange
from datetime import UTC, date, datetime
from uuid import uuid4

from fastapi import HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth.jwt import AuthUser
from app.models.notification import Notification
from app.models.recurring_rule import RecurringRule
from app.models.transaction import Transaction
from app.repositories import (
    NotificationRepository,
    RecurringRuleRepository,
    TokenLedgerRepository,
    TransactionRepository,
    UserRuntimeStateRepository,
    UserSettingsRepository,
)
from app.schemas.enums import (
    RecurringFrequency,
    TransactionCategory,
    TransactionType,
    is_category_valid_for_type,
)
from app.schemas.recurring import RecurringRuleCreateDTO, RecurringRuleUpdateDTO
from app.schemas.setup import SetupDTO
from app.schemas.transaction import TransactionCreateDTO, TransactionUpdateDTO
from app.services.calculations import (
    calculate_available_tokens,
    calculate_boring_streak,
    calculate_metrics,
    calculate_necessity_eligible_amount,
    calculate_safety_snapshot,
    calculate_streak_multiplier,
    calculate_token_cost_for_fun,
    calculate_tokens_for_necessity,
    calculate_weekly_necessity_spend_by_category,
    calculate_weekly_tokens_earned,
    category_totals,
    get_week_start,
    weekly_necessity_budget_for_category,
)


def api_error(code: str, message: str, *, details: dict | None = None, status_code: int = 400) -> HTTPException:
    return HTTPException(status_code=status_code, detail={"code": code, "message": message, "details": details})


class BudgetService:
    def __init__(self, db: Session, auth_user: AuthUser):
        self.db = db
        self.user = auth_user
        self.settings_repo = UserSettingsRepository(db)
        self.tx_repo = TransactionRepository(db)
        self.ledger_repo = TokenLedgerRepository(db)
        self.recurring_repo = RecurringRuleRepository(db)
        self.notification_repo = NotificationRepository(db)
        self.runtime_repo = UserRuntimeStateRepository(db)

    def _serialize_setup(self, settings) -> dict:
        return {
            "income": float(settings.income),
            "savingsPercent": float(settings.savings_percent),
            "fixedCosts": {
                "rent": float(settings.rent),
                "utilities": float(settings.utilities),
                "subscriptions": float(settings.subscriptions),
            },
            "weeklyNecessities": {
                "groceries": float(settings.weekly_groceries),
                "transport": float(settings.weekly_transport),
                "laundry": float(settings.weekly_laundry),
            },
            "customTokenRate": float(settings.custom_token_rate) if settings.custom_token_rate is not None else None,
            "createdAt": settings.created_at,
            "updatedAt": settings.updated_at,
        }

    def _serialize_transaction(self, tx: Transaction) -> dict:
        return {
            "id": tx.id,
            "date": tx.date,
            "type": tx.type,
            "category": tx.category,
            "amount": float(tx.amount),
            "note": tx.note,
            "override": tx.override,
            "createdAt": tx.created_at,
        }

    def _serialize_ledger(self, entry) -> dict:
        return {
            "transactionId": entry.transaction_id,
            "tokensDelta": float(entry.tokens_delta),
            "reason": entry.reason,
            "capClipped": entry.cap_clipped,
            "date": entry.date,
        }

    def _serialize_recurring_rule(self, rule: RecurringRule) -> dict:
        return {
            "id": rule.id,
            "name": rule.name,
            "category": rule.category,
            "amount": float(rule.amount),
            "frequency": rule.frequency,
            "dueDay": rule.due_day,
            "startDate": rule.start_date,
            "nextDueDate": rule.next_due_date,
            "active": rule.active,
            "createdAt": rule.created_at,
            "updatedAt": rule.updated_at,
        }

    def _serialize_notification(self, notification: Notification) -> dict:
        return {
            "id": notification.id,
            "type": notification.type,
            "title": notification.title,
            "message": notification.message,
            "payload": notification.payload_json,
            "isRead": notification.is_read,
            "createdAt": notification.created_at,
            "readAt": notification.read_at,
        }

    def get_setup(self):
        settings = self.settings_repo.get(self.user.user_id)
        if settings is None:
            return None
        return self._serialize_setup(settings)

    def upsert_setup(self, payload: SetupDTO):
        settings = self.settings_repo.upsert(self.user.user_id, payload)
        self.db.commit()
        self.db.refresh(settings)
        return self._serialize_setup(settings)

    def _load_all(self):
        settings = self.settings_repo.get(self.user.user_id)
        txs = self.tx_repo.list_for_user(self.user.user_id)
        ledger = self.ledger_repo.list_for_user(self.user.user_id)
        return settings, txs, ledger

    def _active_recurring_monthly_total(self, *, exclude_rule_id: str | None = None) -> float:
        total = 0.0
        for rule in self.recurring_repo.list_for_user(self.user.user_id):
            if exclude_rule_id is not None and rule.id == exclude_rule_id:
                continue
            if rule.active:
                total += float(rule.amount)
        return round(total, 2)

    @staticmethod
    def _base_disposable_without_recurring(settings) -> float:
        income = float(settings.income)
        savings_amount = income * (float(settings.savings_percent) / 100.0)
        fixed_base = float(settings.rent) + float(settings.utilities) + float(settings.subscriptions)
        return round(income - (savings_amount + fixed_base), 2)

    def _validate_recurring_budget_limit(
        self,
        *,
        recurring_amount: float,
        recurring_active: bool,
        exclude_rule_id: str | None = None,
    ) -> None:
        if not recurring_active:
            return

        settings = self.settings_repo.get(self.user.user_id)
        if settings is None:
            # Setup may not be saved yet during onboarding; enforce this limit once settings exist.
            return

        current_active_total = self._active_recurring_monthly_total(exclude_rule_id=exclude_rule_id)
        projected_active_total = round(current_active_total + float(recurring_amount), 2)
        max_allowed_total = max(0.0, self._base_disposable_without_recurring(settings))

        if projected_active_total <= max_allowed_total + 1e-9:
            return

        preview_metrics = calculate_metrics(
            settings,
            [],
            streak_multiplier=1.0,
            recurring_monthly_total=projected_active_total,
        )
        raise api_error(
            "RECURRING_BUDGET_EXCEEDED",
            "Active recurring commitments exceed disposable income.",
            details={
                "currentActiveRecurringMonthly": round(current_active_total, 2),
                "attemptedRuleAmount": round(float(recurring_amount), 2),
                "projectedActiveRecurringMonthly": round(projected_active_total, 2),
                "maxAllowedRecurringMonthly": round(max_allowed_total, 2),
                "projectedDisposableIncome": preview_metrics.disposable_income,
                "projectedWeeklyCap": preview_metrics.weekly_cap,
            },
            status_code=status.HTTP_409_CONFLICT,
        )

    def _validate_pair(self, tx_type: str, category: str):
        try:
            tx_type_enum = TransactionType(tx_type)
            category_enum = TransactionCategory(category)
        except ValueError as exc:
            raise api_error("VALIDATION_ERROR", "Invalid transaction type or category", status_code=422) from exc

        if not is_category_valid_for_type(tx_type_enum, category_enum):
            raise api_error("VALIDATION_ERROR", "Category does not match transaction type", status_code=422)

    @staticmethod
    def _due_date_for_month(year: int, month: int, due_day: int) -> date:
        return date(year, month, min(due_day, monthrange(year, month)[1]))

    def _first_due_on_or_after(self, start_date: date, due_day: int, reference_date: date) -> date:
        cursor = date(reference_date.year, reference_date.month, 1)
        for _ in range(240):
            due = self._due_date_for_month(cursor.year, cursor.month, due_day)
            if due >= start_date and due >= reference_date:
                return due
            if cursor.month == 12:
                cursor = date(cursor.year + 1, 1, 1)
            else:
                cursor = date(cursor.year, cursor.month + 1, 1)
        return self._due_date_for_month(reference_date.year, reference_date.month, due_day)

    def _next_month_due(self, cycle_date: date, due_day: int) -> date:
        if cycle_date.month == 12:
            year, month = cycle_date.year + 1, 1
        else:
            year, month = cycle_date.year, cycle_date.month + 1
        return self._due_date_for_month(year, month, due_day)

    def _create_generated_recurring_charge(self, rule: RecurringRule, cycle_date: date) -> bool:
        note = f"[Auto Renewal] {rule.name}"

        with self.db.begin_nested():
            existing = self.tx_repo.get_by_rule_cycle(self.user.user_id, rule.id, cycle_date)
            if existing:
                return False

            tx = Transaction(
                id=str(uuid4()),
                user_id=self.user.user_id,
                date=datetime.now(UTC),
                type=TransactionType.fixed_recurring.value,
                category=rule.category,
                amount=float(rule.amount),
                note=note,
                override=False,
                recurring_rule_id=rule.id,
                charge_cycle_date=cycle_date,
            )
            self.tx_repo.add(tx)
            self.ledger_repo.upsert_for_transaction(
                user_id=self.user.user_id,
                transaction_id=tx.id,
                tokens_delta=0.0,
                reason="fixed_recurring_auto",
                cap_clipped=False,
                date=tx.date,
            )
        return True

    def _process_due_recurring_charges(self) -> bool:
        today = datetime.now(UTC).date()
        due_rules = self.recurring_repo.list_due_for_user(self.user.user_id, today)
        if not due_rules:
            return False

        changed = False
        for rule in due_rules:
            next_due = rule.next_due_date
            for _ in range(120):
                if next_due > today:
                    break
                try:
                    created = self._create_generated_recurring_charge(rule, next_due)
                    changed = changed or created
                except IntegrityError:
                    # Unique guard prevents duplicate cycle inserts under concurrent requests.
                    pass
                next_due = self._next_month_due(next_due, rule.due_day)

            if rule.next_due_date != next_due:
                rule.next_due_date = next_due
                changed = True

        if changed:
            self.db.commit()
        return changed

    def get_snapshot(self):
        self._process_due_recurring_charges()
        settings, txs, ledger = self._load_all()

        week_start = get_week_start()
        weekly_earned = calculate_weekly_tokens_earned(ledger, week_start)
        available_tokens = calculate_available_tokens(ledger)

        streak = calculate_boring_streak(txs)
        streak_multiplier = calculate_streak_multiplier(streak)

        metrics = None
        if settings:
            recurring_total = self._active_recurring_monthly_total()
            metrics_obj = calculate_metrics(
                settings,
                txs,
                streak_multiplier=streak_multiplier,
                recurring_monthly_total=recurring_total,
            )
            metrics = {
                "disposableIncome": metrics_obj.disposable_income,
                "tokenRate": metrics_obj.token_rate,
                "weeklyCap": metrics_obj.weekly_cap,
                "monthlyNecessityEstimate": metrics_obj.monthly_necessity_estimate,
                "savingsAmount": metrics_obj.savings_amount,
                "totalFixedCosts": metrics_obj.total_fixed_costs,
                "activeRecurringMonthly": recurring_total,
                "moneyLeftMonth": metrics_obj.money_left_month,
                "safetyState": metrics_obj.safety_state,
            }

        setup = self._serialize_setup(settings) if settings else None

        return {
            "setup": setup,
            "metrics": metrics,
            "availableTokens": available_tokens,
            "weeklyTokensEarned": weekly_earned,
            "boringStreak": streak,
            "streakMultiplier": streak_multiplier,
            "transactions": [self._serialize_transaction(tx) for tx in txs],
            "ledger": [self._serialize_ledger(entry) for entry in ledger],
            "weekStartDate": week_start,
        }

    def _ensure_setup(self):
        settings = self.settings_repo.get(self.user.user_id)
        if settings is None:
            raise api_error("SETUP_REQUIRED", "User setup is required before transactions", status_code=400)
        return settings

    def create_transaction(self, payload: TransactionCreateDTO):
        self._process_due_recurring_charges()

        settings, txs, ledger = self._load_all()
        if settings is None:
            raise api_error("SETUP_REQUIRED", "User setup is required before transactions", status_code=400)

        streak = calculate_boring_streak(txs)
        streak_multiplier = calculate_streak_multiplier(streak)
        recurring_total = self._active_recurring_monthly_total()
        metrics = calculate_metrics(
            settings,
            txs,
            streak_multiplier=streak_multiplier,
            recurring_monthly_total=recurring_total,
        )
        available_tokens = calculate_available_tokens(ledger)

        if payload.type == TransactionType.fun:
            safety = calculate_safety_snapshot(payload.amount, available_tokens, metrics)
            if safety["status"] != "GREEN" and not payload.override:
                raise api_error(
                    "SAFETY_OVERRIDE_REQUIRED",
                    "Transaction requires explicit safety override",
                    details=safety,
                    status_code=status.HTTP_409_CONFLICT,
                )

        week_start = get_week_start()
        weekly_earned = calculate_weekly_tokens_earned(ledger, week_start)
        necessity_spend_by_category = calculate_weekly_necessity_spend_by_category(txs, week_start)

        now = datetime.now(UTC)
        tx = Transaction(
            id=str(uuid4()),
            user_id=self.user.user_id,
            date=now,
            type=payload.type.value,
            category=payload.category.value,
            amount=payload.amount,
            note=payload.note,
            override=payload.override,
        )
        self.tx_repo.add(tx)

        if payload.type == TransactionType.necessity:
            category_budget = weekly_necessity_budget_for_category(settings, payload.category.value)
            category_spent_before = necessity_spend_by_category.get(payload.category.value, 0.0)
            eligible_amount, blocked_by_budget = calculate_necessity_eligible_amount(payload.amount, category_budget, category_spent_before)
            delta, cap_clipped = calculate_tokens_for_necessity(
                eligible_amount,
                metrics.token_rate,
                metrics.weekly_cap,
                weekly_earned,
            )
            reason = "necessity_no_earn_over_target" if blocked_by_budget else "necessity_earn"
        elif payload.type == TransactionType.fun:
            delta = -calculate_token_cost_for_fun(payload.amount)
            cap_clipped = False
            reason = "fun_spend_override" if payload.override else "fun_spend"
        else:
            delta = 0.0
            cap_clipped = False
            reason = "fixed_recurring"

        self.ledger_repo.upsert_for_transaction(
            user_id=self.user.user_id,
            transaction_id=tx.id,
            tokens_delta=delta,
            reason=reason,
            cap_clipped=cap_clipped,
            date=now,
        )

        self.db.commit()
        self.db.refresh(tx)

        return self._serialize_transaction(tx)

    def update_transaction(self, tx_id: str, payload: TransactionUpdateDTO):
        self._process_due_recurring_charges()

        tx = self.tx_repo.get(self.user.user_id, tx_id)
        if tx is None:
            raise api_error("NOT_FOUND", "Transaction not found", status_code=404)

        if payload.type is not None:
            tx.type = payload.type.value
        if payload.category is not None:
            tx.category = payload.category.value
        if payload.amount is not None:
            tx.amount = payload.amount
        if payload.note is not None:
            tx.note = payload.note
        if payload.override is not None:
            tx.override = payload.override

        self._validate_pair(tx.type, tx.category)

        settings, txs, ledger = self._load_all()
        if settings is None:
            raise api_error("SETUP_REQUIRED", "User setup is required before transactions", status_code=400)

        txs_without_current = [item for item in txs if item.id != tx.id]
        ledger_without_current = [item for item in ledger if item.transaction_id != tx.id]

        streak = calculate_boring_streak(txs_without_current)
        streak_multiplier = calculate_streak_multiplier(streak)
        recurring_total = self._active_recurring_monthly_total()
        metrics = calculate_metrics(
            settings,
            txs_without_current,
            streak_multiplier=streak_multiplier,
            recurring_monthly_total=recurring_total,
        )

        available_tokens = calculate_available_tokens(ledger_without_current)
        if tx.type == TransactionType.fun.value:
            safety = calculate_safety_snapshot(float(tx.amount), available_tokens, metrics)
            if safety["status"] != "GREEN" and not tx.override:
                raise api_error(
                    "SAFETY_OVERRIDE_REQUIRED",
                    "Transaction requires explicit safety override",
                    details=safety,
                    status_code=status.HTTP_409_CONFLICT,
                )

        week_start = get_week_start()
        weekly_earned = calculate_weekly_tokens_earned(ledger_without_current, week_start)
        necessity_spend_by_category = calculate_weekly_necessity_spend_by_category(txs_without_current, week_start)

        if tx.type == TransactionType.necessity.value:
            category_budget = weekly_necessity_budget_for_category(settings, tx.category)
            category_spent_before = necessity_spend_by_category.get(tx.category, 0.0)
            eligible_amount, blocked_by_budget = calculate_necessity_eligible_amount(float(tx.amount), category_budget, category_spent_before)
            delta, cap_clipped = calculate_tokens_for_necessity(eligible_amount, metrics.token_rate, metrics.weekly_cap, weekly_earned)
            reason = "necessity_no_earn_over_target" if blocked_by_budget else "necessity_earn"
        elif tx.type == TransactionType.fun.value:
            delta = -calculate_token_cost_for_fun(float(tx.amount))
            cap_clipped = False
            reason = "fun_spend_override" if tx.override else "fun_spend"
        else:
            delta = 0.0
            cap_clipped = False
            reason = "fixed_recurring"

        self.ledger_repo.upsert_for_transaction(
            user_id=self.user.user_id,
            transaction_id=tx.id,
            tokens_delta=delta,
            reason=reason,
            cap_clipped=cap_clipped,
            date=tx.date,
        )

        self.db.commit()
        self.db.refresh(tx)

        return self._serialize_transaction(tx)

    def delete_transaction(self, tx_id: str):
        self._process_due_recurring_charges()

        tx = self.tx_repo.get(self.user.user_id, tx_id)
        if tx is None:
            raise api_error("NOT_FOUND", "Transaction not found", status_code=404)

        self.ledger_repo.delete_for_transaction(self.user.user_id, tx.id)
        self.tx_repo.delete(tx)
        self.db.commit()

    def list_transactions(self):
        self._process_due_recurring_charges()
        txs = self.tx_repo.list_for_user(self.user.user_id)
        return [self._serialize_transaction(tx) for tx in txs]

    def get_stats(self):
        self._process_due_recurring_charges()
        txs = self.tx_repo.list_for_user(self.user.user_id)
        total = sum(float(tx.amount) for tx in txs)
        by_category = [{"category": category, "amount": amount} for category, amount in category_totals(txs)]
        return {
            "totalSpent": round(total, 2),
            "transactionCount": len(txs),
            "byCategory": by_category,
        }

    def list_recurring_rules(self):
        rules = self.recurring_repo.list_for_user(self.user.user_id)
        return [self._serialize_recurring_rule(rule) for rule in rules]

    def create_recurring_rule(self, payload: RecurringRuleCreateDTO):
        if payload.frequency != RecurringFrequency.monthly:
            raise api_error("VALIDATION_ERROR", "Only monthly recurring frequency is supported", status_code=422)

        name = payload.name.strip()
        if not name:
            raise api_error("VALIDATION_ERROR", "Recurring rule name cannot be empty", status_code=422)

        self._validate_recurring_budget_limit(
            recurring_amount=payload.amount,
            recurring_active=payload.active,
        )

        today = datetime.now(UTC).date()
        start_date = payload.startDate or today
        next_due = self._first_due_on_or_after(start_date, payload.dueDay, today)

        rule = RecurringRule(
            id=str(uuid4()),
            user_id=self.user.user_id,
            name=name,
            category=payload.category.value,
            amount=payload.amount,
            frequency=payload.frequency.value,
            due_day=payload.dueDay,
            start_date=start_date,
            next_due_date=next_due,
            active=payload.active,
        )
        self.recurring_repo.add(rule)
        self.db.commit()
        self.db.refresh(rule)
        return self._serialize_recurring_rule(rule)

    def update_recurring_rule(self, rule_id: str, payload: RecurringRuleUpdateDTO):
        rule = self.recurring_repo.get(self.user.user_id, rule_id)
        if rule is None:
            raise api_error("NOT_FOUND", "Recurring rule not found", status_code=404)

        if payload.frequency is not None and payload.frequency != RecurringFrequency.monthly:
            raise api_error("VALIDATION_ERROR", "Only monthly recurring frequency is supported", status_code=422)

        if payload.name is not None:
            next_name = payload.name.strip()
            if not next_name:
                raise api_error("VALIDATION_ERROR", "Recurring rule name cannot be empty", status_code=422)
            rule.name = next_name

        next_amount = float(payload.amount) if payload.amount is not None else float(rule.amount)
        next_active = payload.active if payload.active is not None else rule.active
        self._validate_recurring_budget_limit(
            recurring_amount=next_amount,
            recurring_active=next_active,
            exclude_rule_id=rule.id,
        )

        if payload.category is not None:
            rule.category = payload.category.value
        if payload.amount is not None:
            rule.amount = payload.amount
        if payload.frequency is not None:
            rule.frequency = payload.frequency.value
        if payload.dueDay is not None:
            rule.due_day = payload.dueDay
        if payload.active is not None:
            rule.active = payload.active

        if payload.startDate is not None:
            rule.start_date = payload.startDate

        today = datetime.now(UTC).date()
        if payload.startDate is not None or payload.dueDay is not None:
            rule.next_due_date = self._first_due_on_or_after(rule.start_date, rule.due_day, today)

        self.db.commit()
        self.db.refresh(rule)
        return self._serialize_recurring_rule(rule)

    def delete_recurring_rule(self, rule_id: str):
        rule = self.recurring_repo.get(self.user.user_id, rule_id)
        if rule is None:
            raise api_error("NOT_FOUND", "Recurring rule not found", status_code=404)

        self.recurring_repo.delete(rule)
        self.db.commit()

    def list_notifications(self, *, limit: int, offset: int, unread_only: bool):
        items = self.notification_repo.list_for_user(
            self.user.user_id,
            limit=limit,
            offset=offset,
            unread_only=unread_only,
        )
        total = self.notification_repo.total_for_user(self.user.user_id, unread_only=unread_only)
        return {
            "items": [self._serialize_notification(item) for item in items],
            "total": total,
            "limit": limit,
            "offset": offset,
        }

    def get_notifications_unread_count(self):
        return {"unreadCount": self.notification_repo.unread_count(self.user.user_id)}

    def mark_notification_read(self, notification_id: str):
        notification = self.notification_repo.get(self.user.user_id, notification_id)
        if notification is None:
            raise api_error("NOT_FOUND", "Notification not found", status_code=404)

        notification = self.notification_repo.mark_read(notification)
        self.db.commit()
        self.db.refresh(notification)
        return self._serialize_notification(notification)

    def mark_all_notifications_read(self):
        marked_count = self.notification_repo.mark_all_read(self.user.user_id)
        self.db.commit()
        return {"markedCount": marked_count}

    def export_csv(self) -> str:
        self._process_due_recurring_charges()
        txs = self.tx_repo.list_for_user(self.user.user_id)
        output = io.StringIO()
        writer = csv.writer(output)
        writer.writerow(["Date", "Type", "Category", "Amount", "Note", "Override"])
        for tx in txs:
            writer.writerow([tx.date.isoformat(), tx.type, tx.category, float(tx.amount), tx.note, tx.override])
        return output.getvalue()

    def wipe_all_data(self):
        txs = self.tx_repo.list_for_user(self.user.user_id)
        for tx in txs:
            self.ledger_repo.delete_for_transaction(self.user.user_id, tx.id)
            self.tx_repo.delete(tx)

        rules = self.recurring_repo.list_for_user(self.user.user_id)
        for rule in rules:
            self.recurring_repo.delete(rule)

        setup = self.settings_repo.get(self.user.user_id)
        if setup:
            self.db.delete(setup)

        self.notification_repo.delete_for_user(self.user.user_id)
        self.runtime_repo.delete_for_user(self.user.user_id)

        self.db.commit()
