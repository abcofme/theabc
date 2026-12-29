from datetime import date, datetime
from functools import cache
from pathlib import Path

from backend.app_activity import APP_TIMEZONE
from paths import IMAGES

WINTER_WELCOME = Path(IMAGES) / "winter" / "приветствие.jpg"


@cache
def winter_welcome_widget() -> tuple[str, str]:
    """Контуры строчных букв ClayText идут в public_data, отдельно от лимита HTML."""
    html = WINTER_WELCOME.with_suffix(".html").read_text(encoding="utf-8")
    letters = WINTER_WELCOME.with_name("clay-text.txt").read_text(encoding="utf-8")
    return html, letters


def banner_path(name: str, *, now: datetime | None = None) -> Path:
    """Выбираем обложку в момент отправки, в том числе при возврате в меню."""
    today = (now.astimezone(APP_TIMEZONE) if now else datetime.now(APP_TIMEZONE)).date()
    # Тот же разовый сезон, что в diary/src/features/winter/winter.js.
    winter = date(2026, 12, 14) <= today < date(2027, 1, 15)
    directory = Path(IMAGES) / "winter" if winter else Path(IMAGES)
    return directory / f"{name}.jpg"
