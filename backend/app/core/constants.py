TRANSACTION_TYPE_VALUES = ("necessity", "fixed_recurring", "fun")

NECESSITY_CATEGORY_VALUES = (
    "groceries",
    "transport",
    "laundry",
    "other_necessity",
)

FIXED_RECURRING_CATEGORY_VALUES = (
    "rent",
    "utilities",
    "subscription",
    "insurance",
    "other_fixed",
)

FUN_CATEGORY_VALUES = (
    "shopping",
    "eating_out",
    "entertainment",
    "other_fun",
)

TRANSACTION_CATEGORY_VALUES = (
    *NECESSITY_CATEGORY_VALUES,
    *FIXED_RECURRING_CATEGORY_VALUES,
    *FUN_CATEGORY_VALUES,
)
