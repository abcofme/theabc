from apscheduler.schedulers.asyncio import AsyncIOScheduler

scheduler = AsyncIOScheduler()

from . import (
    app_mailings,
    mailing,
    new_year,
    diary_reminders,
    monitoring,
    subscriptions,
)

__all__ = ["app_mailings", "mailing", "new_year", "diary_reminders", "monitoring", "subscriptions", "scheduler"]
