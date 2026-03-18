from fastapi import APIRouter, Depends, Query

from app.api.deps import get_budget_service
from app.schemas.notifications import NotificationListDTO, NotificationMarkAllReadDTO, NotificationDTO, NotificationUnreadCountDTO
from app.services import BudgetService

router = APIRouter(tags=["notifications"])


@router.get("/notifications", response_model=NotificationListDTO)
def list_notifications(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    unreadOnly: bool = Query(default=False),
    service: BudgetService = Depends(get_budget_service),
):
    return service.list_notifications(limit=limit, offset=offset, unread_only=unreadOnly)


@router.get("/notifications/unread-count", response_model=NotificationUnreadCountDTO)
def get_unread_count(service: BudgetService = Depends(get_budget_service)):
    return service.get_notifications_unread_count()


@router.patch("/notifications/{notification_id}/read", response_model=NotificationDTO)
def mark_notification_read(notification_id: str, service: BudgetService = Depends(get_budget_service)):
    return service.mark_notification_read(notification_id)


@router.post("/notifications/read-all", response_model=NotificationMarkAllReadDTO)
def mark_all_notifications_read(service: BudgetService = Depends(get_budget_service)):
    return service.mark_all_notifications_read()
