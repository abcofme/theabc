"""Стенд обращается только к изолированному сервису без доступа к основной БД."""
import asyncio
import os
from datetime import datetime, timedelta, timezone

import httpx
from fastapi import HTTPException
from sqlalchemy import select

from backend.database import async_session
from backend.database.models import DiaryEntry
from backend.ember import EmberSearch, _contacts, _sensitive, materials, reserve
from deploy.testing.campfire import CampRequest


async def _request(data, path):
    secret = os.environ.get("EMBER_SECRET", "")
    if len(secret) < 32:
        raise HTTPException(503)
    try:
        async with asyncio.timeout(53), httpx.AsyncClient(timeout=52, trust_env=False) as client:
            response = await client.post(
                "http://test-ember:8001/" + path, json=data,
                headers={"Authorization": f"Bearer {secret}"},
            )
            response.raise_for_status()
            payload = response.json()
            return payload["cards"] if path == "links" else payload
    except (TimeoutError, httpx.HTTPError, ValueError, KeyError, TypeError):
        raise HTTPException(503) from None


async def request_cards(data):
    return await _request(data, "links")


async def fireside(user_id: int, request: CampRequest):
    def clean(words, limit):
        return "" if _sensitive.search(words) else _contacts.sub("…", words).strip()[:limit]

    words = clean(request.words, 4000)
    if not words or not any(c.isalpha() for c in words):
        raise HTTPException(422, "Можно оставить эту мысль в личном черновике без ответа ИИ.")
    if abs((request.today - datetime.now(timezone.utc).date()).days) > 1:
        raise HTTPException(422, "Проверь дату на устройстве.")
    history = [
        {"words": message, "reply": clean(turn.reply, 420)}
        for turn in request.history if (message := clean(turn.words, 1000))
    ]
    await reserve(user_id, "campfire")
    week = []
    if request.include_week:
        async with async_session() as session:
            entries = (await session.execute(
                select(DiaryEntry).where(
                    DiaryEntry.user_id == user_id,
                    DiaryEntry.portrait_match_score >= 0,
                    DiaryEntry.date.between(request.today - timedelta(days=7), request.today - timedelta(days=1)),
                ).order_by(DiaryEntry.date.desc(), DiaryEntry.id.desc()).limit(7)
            )).scalars().all()
        week = [e["text"][:500] for e in materials(entries, [])["entries"]]
    return await _request({"words": words, "history": history, "week": week}, "campfire")


search = EmberSearch(request_cards)
analyze = search.analyze
schedule = search.schedule
