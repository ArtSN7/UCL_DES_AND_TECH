from enum import Enum

from app.core.constants import (
    FIXED_RECURRING_CATEGORY_VALUES,
    FUN_CATEGORY_VALUES,
    NECESSITY_CATEGORY_VALUES,
)


class TransactionType(str, Enum):
    necessity = "necessity"
    fixed_recurring = "fixed_recurring"
    fun = "fun"


class TransactionCategory(str, Enum):
    groceries = "groceries"
    transport = "transport"
    laundry = "laundry"
    other_necessity = "other_necessity"

    rent = "rent"
    utilities = "utilities"
    subscription = "subscription"
    insurance = "insurance"
    other_fixed = "other_fixed"

    shopping = "shopping"
    eating_out = "eating_out"
    entertainment = "entertainment"
    other_fun = "other_fun"


class SafetyState(str, Enum):
    GREEN = "GREEN"
    YELLOW = "YELLOW"
    LOCKED_RISK = "LOCKED_RISK"


class RecurringFrequency(str, Enum):
    monthly = "monthly"


NECESSITY_CATEGORIES = {TransactionCategory(value) for value in NECESSITY_CATEGORY_VALUES}
FIXED_RECURRING_CATEGORIES = {TransactionCategory(value) for value in FIXED_RECURRING_CATEGORY_VALUES}
FUN_CATEGORIES = {TransactionCategory(value) for value in FUN_CATEGORY_VALUES}

CATEGORY_BY_TYPE = {
    TransactionType.necessity: NECESSITY_CATEGORIES,
    TransactionType.fixed_recurring: FIXED_RECURRING_CATEGORIES,
    TransactionType.fun: FUN_CATEGORIES,
}


def is_category_valid_for_type(tx_type: TransactionType, category: TransactionCategory) -> bool:
    return category in CATEGORY_BY_TYPE[tx_type]
