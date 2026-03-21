from datetime import datetime

from pydantic import BaseModel

from app.schemas.enums import SafetyState
from app.schemas.setup import SetupDTO
from app.schemas.transaction import TokenLedgerEntryDTO, TransactionDTO


class DerivedMetricsDTO(BaseModel):
    disposableIncome: float
    tokenRate: float
    weeklyCap: float
    monthlyNecessityEstimate: float
    savingsAmount: float
    totalFixedCosts: float
    activeRecurringMonthly: float
    moneyLeftMonth: float
    safetyState: SafetyState


class SnapshotDTO(BaseModel):
    setup: SetupDTO | None
    metrics: DerivedMetricsDTO | None
    availableTokens: float
    weeklyTokensEarned: float
    boringStreak: int
    streakMultiplier: float
    transactions: list[TransactionDTO]
    ledger: list[TokenLedgerEntryDTO]
    weekStartDate: datetime
