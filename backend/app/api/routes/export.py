from fastapi import APIRouter, Depends, Response

from app.api.deps import get_budget_service
from app.services import BudgetService

router = APIRouter(tags=["export"])


@router.post("/export/csv")
def export_csv(service: BudgetService = Depends(get_budget_service)):
    csv_text = service.export_csv()
    return Response(content=csv_text, media_type="text/csv")


@router.delete("/data", status_code=204)
def wipe_all_data(service: BudgetService = Depends(get_budget_service)):
    service.wipe_all_data()
    return Response(status_code=204)
