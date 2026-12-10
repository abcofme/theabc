"""Authenticated, bounded bridge. Browser input never selects an upstream host."""
import json
import re
from urllib.parse import urlsplit

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import JSONResponse
from sqlalchemy.ext.asyncio import AsyncSession

from backend.api.common import get_session, require_admin
from backend.api.security import validate_twa_data
from backend.codex_access import codex_username
from settings import settings

router = APIRouter(prefix="/api/admin/codex")
CRM_PROJECT = "98b4fed8-531e-47e1-93c3-b87b4ea9c914"
ABC_PROJECT = "2a6b2121-0a5e-461b-b2cd-ede69102c2e3"
MAX_RESPONSE = 8 * 1024 * 1024
ID = r"[a-zA-Z0-9_-]{1,128}"


def invalid():
    raise HTTPException(400, "Неверные параметры Codex")


def text(value, maximum, optional=False):
    if value is None and optional:
        return None
    if not isinstance(value, str) or not value.strip() or len(value) > maximum or "\0" in value:
        invalid()
    return value


def identifier(value):
    if not isinstance(value, str) or not re.fullmatch(ID, value):
        invalid()
    return value


def operation(method, path, body, query, username):
    """Explicit endpoint/field allowlist; privileged actors come from the session."""
    fields = set()
    params = set()
    payload = {}
    deployment = False
    if path == "status" and method == "GET": pass
    elif path == "projects" and method == "GET": pass
    elif path == "projects" and method == "POST":
        fields = {"name"}; payload = {"name": text(body.get("name"), 120)}
    elif path == "threads" and method == "GET":
        params = {"projectId"}
        if "projectId" in query: identifier(query["projectId"])
    elif path == "threads" and method == "POST":
        fields = {"projectId", "title"}
        payload = {"projectId": identifier(body.get("projectId"))}
        if "title" in body: payload["title"] = text(body["title"], 200)
    elif re.fullmatch(f"threads/{ID}", path) and method == "GET": pass
    elif re.fullmatch(f"threads/{ID}/turns", path) and method == "POST":
        fields = {"text", "model", "effort"}; payload = {"text": text(body.get("text"), 100_000)}
        if "model" in body: payload["model"] = text(body["model"], 100)
        if "effort" in body:
            if body["effort"] not in ("none", "minimal", "low", "medium", "high", "xhigh"): invalid()
            payload["effort"] = body["effort"]
    elif re.fullmatch(f"threads/{ID}/stop", path) and method == "POST": pass
    elif re.fullmatch(f"threads/{ID}/approvals/{ID}", path) and method == "POST":
        fields = {"decision"}
        if body.get("decision") not in ("accept", "decline"): invalid()
        payload = {"decision": body["decision"]}
    elif re.fullmatch(f"projects/{ID}/deployment", path) and method == "GET": deployment = True
    elif re.fullmatch(f"projects/{ID}/deploy", path) and method == "POST": deployment = True
    elif re.fullmatch(f"projects/({CRM_PROJECT}|{ABC_PROJECT})/review/(open|approve|reject)", path) and method == "POST":
        deployment = True; fields = {"reviewId"}
        payload = {"reviewId": identifier(body.get("reviewId")), "reviewer": username}
    elif path == "auth/login" and method == "POST": pass
    elif path == "auth/status" and method == "GET": pass
    else: raise HTTPException(404, "Действие Codex не найдено")
    if set(body) - fields or set(query) - params or len(query.multi_items()) != len(query): invalid()
    return "/" + path, payload if method == "POST" else None, deployment


def upstream_url(deployment):
    value = settings.CODEX_DEPLOY_URL if deployment else settings.CODEX_RUNNER_URL
    try:
        url = urlsplit(value)
        if url.scheme not in ("http", "https") or not url.netloc or url.username or url.password or url.path not in ("", "/") or url.query or url.fragment:
            raise ValueError()
        return value.rstrip("/")
    except ValueError:
        raise HTTPException(503, "Сервис Codex ещё не подключён") from None


def upstream_error(status):
    messages = {
        404: (404, "Проект или чат Codex не найден"),
        409: (409, "Операция пока недоступна. Обновите состояние и дождитесь завершения задачи"),
        400: (400, "Codex не принял параметры задачи"),
        422: (400, "Codex не принял параметры задачи"),
        429: (429, "Слишком много запросов. Попробуйте позже"),
        401: (503, "Нет подключения к сервису Codex"),
        403: (503, "Нет подключения к сервису Codex"),
    }
    return HTTPException(*messages.get(status, (502, "Сервис Codex временно недоступен")))


async def forward(method, path, payload, query, deployment):
    base = upstream_url(deployment)
    token = settings.CODEX_BRIDGE_TOKEN.get_secret_value() if settings.CODEX_BRIDGE_TOKEN else ""
    if len(token) < 32: raise HTTPException(503, "Сервис Codex ещё не подключён")
    timeout = 120 if deployment else 30
    try:
        async with httpx.AsyncClient(timeout=timeout, follow_redirects=False, trust_env=False) as client:
            async with client.stream(method, base + path, params=query, json=payload if method == "POST" else None,
                                     headers={"Authorization": "Bearer " + token, "Accept": "application/json"}) as response:
                if response.status_code >= 300: raise upstream_error(response.status_code)
                if "application/json" not in response.headers.get("content-type", "").lower():
                    raise HTTPException(502, "Неверный ответ сервиса Codex")
                raw = bytearray()
                async for chunk in response.aiter_bytes():
                    if len(raw) + len(chunk) > MAX_RESPONSE: raise HTTPException(502, "Ответ Codex слишком большой")
                    raw.extend(chunk)
                result = json.loads(raw.decode("utf-8").replace(token, "[скрыто]"))
                if not isinstance(result, dict): raise ValueError()
                return result
    except httpx.TimeoutException:
        raise HTTPException(504, "Codex не ответил вовремя. Обновите состояние перед повторной отправкой") from None
    except (httpx.HTTPError, ValueError, UnicodeError):
        raise HTTPException(502, "Не удалось связаться с сервисом Codex") from None


@router.api_route("/{path:path}", methods=["GET", "POST"])
async def bridge(path: str, request: Request,
                 user_data: dict = Depends(validate_twa_data), session: AsyncSession = Depends(get_session)):
    user = await require_admin(user_data, session)
    username = codex_username(user)
    if not username: raise HTTPException(403, "У этого аккаунта нет доступа к Codex")
    # Release the DB transaction before waiting for a long runtime response.
    await session.commit()
    body = {}
    if request.method == "POST":
        try: body = await request.json()
        except ValueError: invalid()
        if not isinstance(body, dict): invalid()
    target, payload, deployment = operation(request.method, path, body, request.query_params, username)
    result = await forward(request.method, target, payload, request.query_params, deployment)
    return JSONResponse(result, headers={"Cache-Control": "private, no-store"})
