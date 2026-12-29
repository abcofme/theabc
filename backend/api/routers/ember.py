"""Фоновый поиск связей в разобранных записях. Листики повторно не списываются."""
import asyncio

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from loguru import logger

from backend.api.ai_jobs import check_prompt_size
from backend.api.common import AI_MODEL, ai_endpoint
from backend.api.security import validate_twa_data
from backend.ember import EmberRequest, EmberSearch
from backend.ember_prompt import parse, prompt

router = APIRouter()


async def request_cards(data):
    url, token = ai_endpoint()
    if not url or not url.startswith("https://") or not token:
        raise HTTPException(503)
    message = prompt(data)
    check_prompt_size(message)
    try:
        async with asyncio.timeout(48), httpx.AsyncClient(timeout=45, trust_env=False) as client:
            response = await client.post(
                url, headers={"Authorization": f"Bearer {token}"},
                json={"model": AI_MODEL, "max_tokens": 3200, "messages": [{"role": "user", "content": message}]},
            )
            response.raise_for_status()
        choice = response.json()["choices"][0]
        if choice.get("finish_reason") not in (None, "stop", "end_turn"):
            raise ValueError("incomplete")
        return parse(choice["message"]["content"], data)
    except Exception as error:
        # Не журналируем тексты, ответ, URL агента и ключи.
        status = error.response.status_code if isinstance(error, httpx.HTTPStatusError) else None
        logger.warning("Ember unavailable: {}, status={}", type(error).__name__, status)
        raise HTTPException(503) from None


search = EmberSearch(request_cards)


async def after_change(request: Request, user_data: dict = Depends(validate_twa_data)):
    # Только после успешного ответа. Отправка запроса к модели не задерживает запись.
    yield
    if getattr(request.app.state, "test_dialogue", False):
        return  # У изолированного стенда свой обработчик и другой сервис.
    path = request.url.path
    if path == "/api/profile" or (
        request.method in {"POST", "PATCH", "DELETE"}
        and path.startswith(("/api/diary", "/api/tests/", "/api/analyze-reaction/"))
        and not path.endswith(("/transcribe", "/rating"))
    ):
        search.schedule(user_data["id"], request.headers.get("X-ABC-Ember-Day"))


@router.post("/api/ember/links")
async def ember_links(req: EmberRequest, response: Response, user_data: dict = Depends(validate_twa_data)):
    response.headers["Cache-Control"] = "private, no-store"
    return await search.analyze(user_data["id"], req)
