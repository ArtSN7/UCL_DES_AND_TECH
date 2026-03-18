from datetime import datetime

from pydantic import BaseModel, Field


class FixedCostsDTO(BaseModel):
    rent: float = Field(ge=0)
    utilities: float = Field(ge=0)
    subscriptions: float = Field(ge=0)


class WeeklyNecessitiesDTO(BaseModel):
    groceries: float = Field(ge=0)
    transport: float = Field(ge=0)
    laundry: float = Field(ge=0)


class SetupDTO(BaseModel):
    income: float = Field(ge=0)
    savingsPercent: float = Field(ge=0, le=99)
    fixedCosts: FixedCostsDTO
    weeklyNecessities: WeeklyNecessitiesDTO
    customTokenRate: float | None = Field(default=None, ge=0)
    createdAt: datetime | None = None
    updatedAt: datetime | None = None
