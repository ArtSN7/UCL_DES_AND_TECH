from fastapi import APIRouter, Depends, Response

from app.api.deps import get_budget_service
from app.schemas.transaction import TransactionCreateDTO, TransactionDTO, TransactionUpdateDTO
from app.services import BudgetService

router = APIRouter(tags=["transactions"])


@router.get("/transactions", response_model=list[TransactionDTO])
def list_transactions(service: BudgetService = Depends(get_budget_service)):
    return service.list_transactions()


@router.post("/transactions", response_model=TransactionDTO, status_code=201)
def create_transaction(payload: TransactionCreateDTO, service: BudgetService = Depends(get_budget_service)):
    return service.create_transaction(payload)


@router.patch("/transactions/{tx_id}", response_model=TransactionDTO)
def patch_transaction(tx_id: str, payload: TransactionUpdateDTO, service: BudgetService = Depends(get_budget_service)):
    return service.update_transaction(tx_id, payload)


@router.delete("/transactions/{tx_id}", status_code=204)
def delete_transaction(tx_id: str, service: BudgetService = Depends(get_budget_service)):
    service.delete_transaction(tx_id)
    return Response(status_code=204)
