from app.api.routes.export import router as export_router
from app.api.routes.health import router as health_router
from app.api.routes.me import router as me_router
from app.api.routes.notifications import router as notifications_router
from app.api.routes.recurring import router as recurring_router
from app.api.routes.setup import router as setup_router
from app.api.routes.snapshot import router as snapshot_router
from app.api.routes.stats import router as stats_router
from app.api.routes.transactions import router as transactions_router

__all__ = [
    "health_router",
    "me_router",
    "notifications_router",
    "recurring_router",
    "setup_router",
    "snapshot_router",
    "transactions_router",
    "stats_router",
    "export_router",
]
