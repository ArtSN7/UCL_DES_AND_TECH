from fastapi import APIRouter, Depends

from app.api.deps import get_budget_service
from app.schemas.snapshot import SnapshotDTO
from app.services import BudgetService

router = APIRouter(tags=["snapshot"])


@router.get("/snapshot", response_model=SnapshotDTO)
def get_snapshot(service: BudgetService = Depends(get_budget_service)):
    return service.get_snapshot()
