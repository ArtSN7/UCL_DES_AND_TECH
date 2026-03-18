from fastapi import APIRouter, Depends, Response

from app.api.deps import get_budget_service
from app.schemas.recurring import RecurringRuleCreateDTO, RecurringRuleDTO, RecurringRuleUpdateDTO
from app.services import BudgetService

router = APIRouter(tags=["recurring"])


@router.get("/recurring", response_model=list[RecurringRuleDTO])
def list_recurring(service: BudgetService = Depends(get_budget_service)):
    return service.list_recurring_rules()


@router.post("/recurring", response_model=RecurringRuleDTO, status_code=201)
def create_recurring(payload: RecurringRuleCreateDTO, service: BudgetService = Depends(get_budget_service)):
    return service.create_recurring_rule(payload)


@router.patch("/recurring/{rule_id}", response_model=RecurringRuleDTO)
def patch_recurring(rule_id: str, payload: RecurringRuleUpdateDTO, service: BudgetService = Depends(get_budget_service)):
    return service.update_recurring_rule(rule_id, payload)


@router.delete("/recurring/{rule_id}", status_code=204)
def delete_recurring(rule_id: str, service: BudgetService = Depends(get_budget_service)):
    service.delete_recurring_rule(rule_id)
    return Response(status_code=204)
