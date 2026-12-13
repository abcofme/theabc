def format_diary_entry(event: str, reaction: str) -> str:
    """Единый текст для анализа дневника и отчётов, включая старые записи из двух полей."""
    if reaction:
        return f"Событие: {event}\nРеакция: {reaction}"
    return f"Запись: {event}"
