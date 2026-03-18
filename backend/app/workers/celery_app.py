from __future__ import annotations

from types import SimpleNamespace

try:
    from celery import Celery
    from celery.schedules import crontab
except ModuleNotFoundError:  # pragma: no cover - local test fallback without celery installed.
    class _DummyConf(SimpleNamespace):
        def update(self, **kwargs):
            for key, value in kwargs.items():
                setattr(self, key, value)

    class Celery:  # type: ignore[override]
        def __init__(self, *_args, **_kwargs):
            self.conf = _DummyConf(beat_schedule={})

        def task(self, *_args, **_kwargs):
            def decorator(func):
                return func

            return decorator

        def autodiscover_tasks(self, *_args, **_kwargs):
            return None

    def crontab(*_args, **_kwargs):  # type: ignore[override]
        return {}

from app.core.config import settings


celery_app = Celery(
    "funfund_workers",
    broker=settings.celery_broker_url,
    backend=settings.celery_result_backend,
)

celery_app.conf.update(
    timezone=settings.celery_timezone,
    enable_utc=True,
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
)

celery_app.conf.beat_schedule = {
    "subscription-renewal-hourly": {
        "task": "app.workers.tasks.run_subscription_renewal",
        "schedule": crontab(minute=0),
    },
    "daily-boring-streak-refresh": {
        "task": "app.workers.tasks.run_daily_streak_recompute",
        "schedule": crontab(minute=5, hour=0),
    },
    "weekly-runtime-reset": {
        "task": "app.workers.tasks.run_weekly_cap_reset",
        "schedule": crontab(minute=10, hour=0, day_of_week=1),  # Monday UTC
    },
    "safety-monitor-30m": {
        "task": "app.workers.tasks.run_safety_monitor",
        "schedule": crontab(minute="*/30"),
    },
}

# Ensure task modules are registered when worker/beat boot.
celery_app.autodiscover_tasks(["app.workers"])
