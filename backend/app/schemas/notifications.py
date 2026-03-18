from datetime import datetime

from pydantic import BaseModel, Field


class NotificationDTO(BaseModel):
    id: str
    type: str
    title: str
    message: str
    payload: dict | None = None
    isRead: bool
    createdAt: datetime
    readAt: datetime | None = None


class NotificationListDTO(BaseModel):
    items: list[NotificationDTO]
    total: int
    limit: int
    offset: int


class NotificationUnreadCountDTO(BaseModel):
    unreadCount: int


class NotificationMarkAllReadDTO(BaseModel):
    markedCount: int = Field(ge=0)
