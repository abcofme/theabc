"""Доступ к одному агенту Timeweb из закрытой сети. Нет доступа к БД, Redis или Caddy."""

import asyncio
import json
import os
import secrets
from typing import Literal
from urllib.parse import urlsplit

import httpx
from fastapi import FastAPI, HTTPException, Request
from loguru import logger
from pydantic import BaseModel, ConfigDict, Field

from backend.ember_prompt import parse, prompt
from deploy.testing import campfire

app = FastAPI(openapi_url=None, docs_url=None, redoc_url=None)
slots = asyncio.Semaphore(2)
# В API одновременно до четырёх заданий, у портрета два запроса на задание.
completion_slots = asyncio.Semaphore(8)

# Сервис не импортирует backend.api.common, которому нужны секреты БД и бота.
MODEL = "claude-haiku-5-5"
MAX_CHARS = 120_000
MAX_RESPONSE_BYTES = 1_048_576


class Message(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    role: Literal["system", "user", "assistant"]
    content: str = Field(min_length=1, max_length=MAX_CHARS)


class Completion(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    model: Literal[MODEL]
    messages: list[Message] = Field(min_length=1, max_length=66)
    max_tokens: int | None = Field(default=None, ge=1, le=16_000)


def configured():
    try:
        url = urlsplit(os.getenv("EMBER_AI_URL", ""))
    except ValueError:
        return False
    return (
        url.scheme == "https" and url.netloc in ("agent.timeweb.cloud", "agent.timeweb.cloud:443")
        and url.path.endswith("/chat/completions") and not url.query and not url.fragment
        and bool(os.getenv("EMBER_AI_TOKEN")) and len(os.getenv("EMBER_SECRET", "")) >= 32
    )


@app.get("/health")
async def health():
    if not configured():
        raise HTTPException(503)
    return {"status": "ok"}


def authorize(request):
    headers = request.headers.getlist("authorization")
    if not configured() or len(headers) != 1 or not secrets.compare_digest(
        headers[0].encode(), ("Bearer " + os.environ["EMBER_SECRET"]).encode(),
    ):
        raise HTTPException(404)


async def read_json(chunks, limit):
    body = bytearray()
    async for chunk in chunks:
        if len(body) + len(chunk) > limit:
            raise OverflowError("too large")
        body.extend(chunk)
    return json.loads(body)


async def receive(request, limit):
    if request.headers.get("content-type", "").split(";")[0] != "application/json":
        raise HTTPException(415)
    try:
        async with asyncio.timeout(5):
            return await read_json(request.stream(), limit)
    except TimeoutError:
        raise HTTPException(408) from None
    except OverflowError:
        raise HTTPException(413) from None
    except (ValueError, RecursionError):
        raise HTTPException(400) from None


async def complete(payload, *, timeout):
    # Не пересылаем заголовки API, сетевые параметры и адрес из запроса.
    async with asyncio.timeout(timeout), httpx.AsyncClient(timeout=timeout, trust_env=False) as client:
        async with client.stream(
            "POST", os.environ["EMBER_AI_URL"], json=payload, follow_redirects=False,
            headers={"Authorization": "Bearer " + os.environ["EMBER_AI_TOKEN"]},
        ) as response:
            response.raise_for_status()
            choice = (await read_json(response.aiter_bytes(), MAX_RESPONSE_BYTES))["choices"][0]
    content = choice["message"]["content"]
    finish = choice.get("finish_reason")
    if not isinstance(content, str) or not isinstance(finish, (str, type(None))):
        raise ValueError("invalid agent response")
    return {"message": {"content": content}, "finish_reason": finish}


def unavailable(error, *, retry_missing=False):
    # Не журналируем тексты, ответ, URL агента и ключи.
    status = error.response.status_code if isinstance(error, httpx.HTTPStatusError) else None
    logger.warning("Ember unavailable: {}, status={}", type(error).__name__, status)
    # Отчёты, совместимость и портрет повторяют запрос при 404 у агента.
    return HTTPException(404 if retry_missing and status == 404 else 503)


@app.post("/v1/chat/completions")
async def completions(request: Request):
    authorize(request)
    if completion_slots.locked():
        raise HTTPException(503)
    async with completion_slots:
        # Допускаем JSON с экранированными символами Unicode.
        data = await receive(request, 6 * MAX_CHARS + 4096)
        try:
            job = Completion.model_validate(data)
        except ValueError:
            raise HTTPException(422) from None
        if sum(len(item.content) for item in job.messages) > MAX_CHARS:
            raise HTTPException(413)
        roles = tuple(item.role for item in job.messages)
        # Один системный промпт и до 32 полных пар, затем новая реплика.
        alternating = ("system", "user") + ("assistant", "user") * ((len(roles) - 2) // 2)
        if roles != ("user",) and roles != alternating:
            raise HTTPException(422)
        try:
            # Те же ограничения времени, что у вызывающих методов API, с запасом на ответ.
            timeout = 42 if job.max_tokens is None else 116 if job.max_tokens == 8192 else 176
            choice = await complete(job.model_dump(exclude_none=True), timeout=timeout)
            return {"choices": [choice]}
        except Exception as error:
            raise unavailable(error, retry_missing=True) from None


async def generate(data, *, conversation=False):
    payload = {
        "model": MODEL,
        "max_tokens": 650 if conversation else 3200,
        "messages": [{"role": "user", "content": campfire.prompt(data) if conversation else prompt(data)}],
    }
    choice = await complete(payload, timeout=45)
    if choice.get("finish_reason") not in (None, "stop", "end_turn"):
        raise ValueError("incomplete")
    text = choice["message"]["content"]
    return campfire.parse(text) if conversation else {"cards": parse(text, data)}


@app.post("/links")
@app.post("/campfire")
async def links(request: Request):
    authorize(request)
    if slots.locked():
        raise HTTPException(503)
    async with slots:
        data = await receive(request, 160_000)
        try:
            return await generate(data, conversation=request.url.path == "/campfire")
        except Exception as error:
            raise unavailable(error) from None
