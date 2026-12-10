"""Codex has the same two operators as CRM, identified by immutable Telegram IDs."""
from backend.api.common import is_admin
from settings import settings


def codex_username(user) -> str | None:
    if not is_admin(user):
        return None
    for username in ("key_crp", "ingenfrid"):
        if settings.CODEX_ACCOUNTS.get(username) == user.id:
            return username
    return None
