from datetime import datetime

from pydantic import BaseModel, Field, model_validator

from app.schemas.enums import (
    SafetyState,
    TransactionCategory,
    TransactionType,
    is_category_valid_for_type,
)


class TransactionCreateDTO(BaseModel):
    type: TransactionType
    category: TransactionCategory
    amount: float = Field(gt=0)
    note: str = ""
    override: bool = False

    @model_validator(mode="after")
    def validate_pair(self):
        if not is_category_valid_for_type(self.type, self.category):
            raise ValueError("Category does not match transaction type")
        return self


class TransactionUpdateDTO(BaseModel):
    type: TransactionType | None = None
    category: TransactionCategory | None = None
    amount: float | None = Field(default=None, gt=0)
    note: str | None = None
    override: bool | None = None

    @model_validator(mode="after")
    def validate_pair(self):
        if self.type is not None and self.category is not None and not is_category_valid_for_type(self.type, self.category):
            raise ValueError("Category does not match transaction type")
        return self


class TransactionDTO(BaseModel):
    id: str
    date: datetime
    type: TransactionType
    category: TransactionCategory
    amount: float
    note: str
    override: bool
    createdAt: datetime


class TokenLedgerEntryDTO(BaseModel):
    transactionId: str
    tokensDelta: float
    reason: str
    capClipped: bool
    date: datetime


class SafetySnapshotDTO(BaseModel):
    status: SafetyState
    reason: str
    projectedSavingsImpact: float
