from pydantic import BaseModel

from app.schemas.enums import TransactionCategory


class CategoryStatDTO(BaseModel):
    category: TransactionCategory
    amount: float


class StatsDTO(BaseModel):
    totalSpent: float
    transactionCount: int
    byCategory: list[CategoryStatDTO]
