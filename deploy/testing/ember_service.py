"""Единственный выход огонька к ИИ. Сервис не подключён к БД, Redis или Caddy."""

import asyncio
import os
import secrets
from urllib.parse import urlsplit

import httpx
from fastapi import FastAPI, HTTPException, Request
from loguru import logger

from deploy.testing import campfire
from deploy.testing.ember_prompt import parse, prompt

app = FastAPI(openapi_url=None, docs_url=None, redoc_url=None)
slots = asyncio.Semaphore(2)


def configured():
    url = urlsplit(os.getenv("EMBER_AI_URL", ""))
    return (
        url.scheme == "https" and url.hostname == "agent.timeweb.cloud"
        and url.path.endswith("/chat/completions") and bool(os.getenv("EMBER_AI_TOKEN"))
        and len(os.getenv("EMBER_SECRET", "")) >= 32
    )


@app.get("/health")
async def health():
    if not configured():
        raise HTTPException(503)
    return {"status": "ok"}


async def generate(data, *, conversation=False):
    payload = {
        "model": "claude-haiku-5-5",  # Агент Timeweb выбирает модель в своей конфигурации.
        "max_tokens": 650 if conversation else 3200,
        "messages": [{"role": "user", "content": campfire.prompt(data) if conversation else prompt(data)}],
    }
    async with httpx.AsyncClient(timeout=45, trust_env=False) as client:
        response = await client.post(
            os.environ["EMBER_AI_URL"], json=payload,
            headers={"Authorization": "Bearer " + os.environ["EMBER_AI_TOKEN"]},
        )
        response.raise_for_status()
    choice = response.json()["choices"][0]
    if choice.get("finish_reason") not in (None, "stop", "end_turn"):
        raise ValueError("incomplete")
    text = choice["message"]["content"]
    return campfire.parse(text) if conversation else {"cards": parse(text, data)}


@app.post("/links")
@app.post("/campfire")
async def links(request: Request):
    if not configured() or not secrets.compare_digest(
        request.headers.get("authorization", "").encode(), ("Bearer " + os.environ["EMBER_SECRET"]).encode(),
    ):
        raise HTTPException(404)
    if slots.locked():
        raise HTTPException(503)
    body = await request.body()
    if len(body) > 160_000:
        raise HTTPException(413)
    try:
        async with slots, asyncio.timeout(48):
            return await generate(await request.json(), conversation=request.url.path == "/campfire")
    except Exception as error:
        # Не журналируем тексты, ответ, URL агента и ключи.
        status = error.response.status_code if isinstance(error, httpx.HTTPStatusError) else None
        logger.warning("Ember unavailable: {}, status={}", type(error).__name__, status)
        raise HTTPException(503) from None
