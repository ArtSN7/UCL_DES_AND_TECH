from fastapi import APIRouter, Depends

from app.api.deps import get_budget_service
from app.schemas.stats import StatsDTO
from app.services import BudgetService

router = APIRouter(tags=["stats"])


@router.get("/stats", response_model=StatsDTO)
def get_stats(service: BudgetService = Depends(get_budget_service)):
    return service.get_stats()
