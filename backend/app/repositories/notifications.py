from datetime import UTC, datetime

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.models.notification import Notification


class NotificationRepository:
    def __init__(self, db: Session):
        self.db = db

    def list_for_user(self, user_id: str, *, limit: int, offset: int, unread_only: bool = False) -> list[Notification]:
        stmt = select(Notification).where(Notification.user_id == user_id)
        if unread_only:
            stmt = stmt.where(Notification.is_read.is_(False))
        stmt = stmt.order_by(Notification.created_at.desc()).limit(limit).offset(offset)
        return list(self.db.scalars(stmt).all())

    def total_for_user(self, user_id: str, *, unread_only: bool = False) -> int:
        stmt = select(func.count(Notification.id)).where(Notification.user_id == user_id)
        if unread_only:
            stmt = stmt.where(Notification.is_read.is_(False))
        return int(self.db.scalar(stmt) or 0)

    def unread_count(self, user_id: str) -> int:
        stmt = select(func.count(Notification.id)).where(Notification.user_id == user_id, Notification.is_read.is_(False))
        return int(self.db.scalar(stmt) or 0)

    def get(self, user_id: str, notification_id: str) -> Notification | None:
        stmt = select(Notification).where(Notification.user_id == user_id, Notification.id == notification_id)
        return self.db.scalar(stmt)

    def add(self, notification: Notification) -> Notification:
        self.db.add(notification)
        self.db.flush()
        return notification

    def mark_read(self, notification: Notification) -> Notification:
        if not notification.is_read:
            notification.is_read = True
            notification.read_at = datetime.now(UTC)
            self.db.flush()
        return notification

    def mark_all_read(self, user_id: str) -> int:
        unread = self.list_for_user(user_id, limit=10000, offset=0, unread_only=True)
        if not unread:
            return 0
        now = datetime.now(UTC)
        for item in unread:
            item.is_read = True
            item.read_at = now
        self.db.flush()
        return len(unread)

    def delete_for_user(self, user_id: str) -> None:
        self.db.execute(delete(Notification).where(Notification.user_id == user_id))
        self.db.flush()
