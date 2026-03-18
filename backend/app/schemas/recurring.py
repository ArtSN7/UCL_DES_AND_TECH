from datetime import date, datetime

from pydantic import BaseModel, Field, model_validator

from app.schemas.enums import (
    FIXED_RECURRING_CATEGORIES,
    RecurringFrequency,
    TransactionCategory,
)


class RecurringRuleCreateDTO(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    category: TransactionCategory
    amount: float = Field(gt=0)
    frequency: RecurringFrequency = RecurringFrequency.monthly
    dueDay: int = Field(ge=1, le=31)
    startDate: date | None = None
    active: bool = True

    @model_validator(mode="after")
    def validate_category(self):
        if self.category not in FIXED_RECURRING_CATEGORIES:
            raise ValueError("Recurring rules must use fixed recurring categories")
        return self


class RecurringRuleUpdateDTO(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    category: TransactionCategory | None = None
    amount: float | None = Field(default=None, gt=0)
    frequency: RecurringFrequency | None = None
    dueDay: int | None = Field(default=None, ge=1, le=31)
    startDate: date | None = None
    active: bool | None = None

    @model_validator(mode="after")
    def validate_category(self):
        if self.category is not None and self.category not in FIXED_RECURRING_CATEGORIES:
            raise ValueError("Recurring rules must use fixed recurring categories")
        return self


class RecurringRuleDTO(BaseModel):
    id: str
    name: str
    category: TransactionCategory
    amount: float
    frequency: RecurringFrequency
    dueDay: int
    startDate: date
    nextDueDate: date
    active: bool
    createdAt: datetime
    updatedAt: datetime
