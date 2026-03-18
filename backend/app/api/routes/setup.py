from fastapi import APIRouter, Depends

from app.api.deps import get_budget_service
from app.schemas.setup import SetupDTO
from app.services import BudgetService

router = APIRouter(tags=["setup"])


@router.get("/setup", response_model=SetupDTO | None)
def get_setup(service: BudgetService = Depends(get_budget_service)):
    return service.get_setup()


@router.put("/setup", response_model=SetupDTO)
def put_setup(payload: SetupDTO, service: BudgetService = Depends(get_budget_service)):
    return service.upsert_setup(payload)
