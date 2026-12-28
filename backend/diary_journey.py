"""Отметки к одной записи. Их сохранение не запускает ИИ и не создаёт вторую запись."""

import re
from typing import Literal

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import func, select

from backend.analysis_results import has_test_result
from backend.database.models import DiaryEntry, Progress
from backend.database.patterns.result import result_for_points
from backend.diary_questions import diary_questions


async def checked_focus(session, user_id: int, focus) -> dict | None:
    if focus is None:
        return None
    if not isinstance(focus, dict) or type(focus.get("test_id")) is not int or not 0 < focus["test_id"] < 2**31:
        raise HTTPException(400, "Выбери вопрос из результата теста.")
    test_id = focus["test_id"]
    progress = await session.scalar(
        select(Progress).where(Progress.test_id == test_id, Progress.user_id == user_id)
        .order_by(Progress.created_at.desc(), Progress.id.desc()).limit(1)
    )
    if not progress or not has_test_result(progress.hardcode_value, progress.value):
        raise HTTPException(409, "Результат теста уже недоступен. Открой тест ещё раз.")
    result = None if progress.hardcode_value else await session.scalar(result_for_points(test_id, progress.value))
    if focus.get("question") not in diary_questions(test_id, result):
        raise HTTPException(409, "Результат изменился. Выбери вопрос из нового результата.")
    return {"test_id": test_id, "question": focus["question"]}


def suggested_step(entry: DiaryEntry) -> dict | None:
    """Берём действие только из полноценного ответа, никогда из уточнения или кризисного сообщения."""
    if entry.portrait_match_score is None or entry.portrait_match_score < 0:
        return None
    text = entry.portrait_match_explanation or ""
    parts = re.split(r"(?m)^#{1,4}[ \t]+([^\n]+)\n", text)
    sections = {title.strip(" *:\r").lower(): body.strip() for title, body in zip(parts[1::2], parts[2::2], strict=True)}
    step = sections.get("могу предложить попробовать", "")
    check = sections.get("что проверить после", "").split("\n\n")[0].strip(" \r\n*")
    if not step or not check or "?" not in check or len(step) > 1600 or len(check) > 500:
        return None
    if re.search(r"не предлагаю|не предлагается|нет подходящего|не могу предложить", step, re.I):
        return None
    return {"step": step.replace("**", ""), "check": check}


class Reflection(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    version: str = Field(max_length=40)
    action: Literal["save", "take", "finish", "defer"]
    fit: Literal["Похоже", "В этот раз иначе", "Пока не знаю"] | None = None
    wish: str | None = Field(default=None, min_length=1, max_length=90)
    energy: Literal["Меньше", "Столько же", "Больше"] | None = None
    note: str | None = Field(default=None, max_length=400)
    outcome: Literal["Стало легче", "Без перемен", "Стало труднее"] | None = None


def apply_reflection(entry: DiaryEntry, data: Reflection) -> None:
    journey = dict(entry.journey or {})
    if not entry.updated_at or entry.updated_at.isoformat() != data.version:
        raise HTTPException(409, "Запись изменилась. Открой её ещё раз.")
    if entry.portrait_match_score is None or entry.portrait_match_score < 0:
        raise HTTPException(409, "Сначала дождись ответа дневника.")
    if data.action in {"finish", "defer"}:
        if not journey.get("step") or journey.get("outcome"):
            raise HTTPException(409, "Этот шаг уже закрыт.")
        if data.action == "finish":
            if not data.outcome:
                raise HTTPException(400, "Выбери, что изменилось после шага.")
            journey["outcome"] = data.outcome
        else:
            journey.pop("step")
            journey.pop("check", None)
    else:
        if journey.get("step"):
            raise HTTPException(409, "Для этой записи уже выбран шаг.")
        journey.update({key: getattr(data, key) for key in ("fit", "wish", "energy", "note")})
        journey["reviewed"] = True
        if data.action == "take":
            suggestion = suggested_step(entry)
            if not suggestion:
                raise HTTPException(409, "В ответе нет отдельного шага.")
            journey.update(suggestion)
    entry.journey = journey


def report_notes(journey: dict | None) -> str:
    """Не выдаём вопрос, предположение или ещё не выполненный шаг за опыт человека."""
    if not journey:
        return ""
    fields = [
        ("Отклик на разбор", journey.get("fit")),
        ("Уточнение", journey.get("note")),
        ("Чего хотелось", journey.get("wish")),
        ("Сколько сил стало после события", journey.get("energy")),
    ]
    if journey.get("outcome"):
        fields.extend([("Что удалось попробовать", journey.get("step")), ("Как прошло", journey["outcome"])])
    return "".join(f"\n{label}: {value}" for label, value in fields if value)


async def branch_summary(session, user_id: int) -> dict:
    own = DiaryEntry.user_id == user_id
    journey = DiaryEntry.journey
    outcome = journey["outcome"].as_string()
    total, flowers = (await session.execute(select(func.count(), func.count(outcome)).where(own))).one()
    if not total:
        return {"total": 0, "flowers": 0, "leaves": [], "pending": None}
    # Порядок создания не меняется, если записать вчерашнее событие или дополнить старую запись.
    size = (total - 1) % 5 + 1
    leaves = (await session.execute(
        select(DiaryEntry.id, outcome).where(own).order_by(DiaryEntry.id.desc()).limit(size)
    )).all()
    pending = (await session.execute(
        select(DiaryEntry.id, DiaryEntry.date, DiaryEntry.updated_at, journey)
        .where(own, DiaryEntry.portrait_match_score >= 0, journey["step"].as_string().is_not(None), outcome.is_(None))
        .order_by(DiaryEntry.id.desc()).limit(1)
    )).first()
    return {
        "total": total, "flowers": flowers,
        "leaves": [{"id": row.id, "flower": bool(row[1])} for row in reversed(leaves)],
        "pending": None if pending is None else {
            "id": pending.id, "date": pending.date.isoformat(), "version": pending.updated_at.isoformat(),
            "journey": {"step": pending.journey["step"], "check": pending.journey["check"]},
        },
    }
