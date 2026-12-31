"""Private, transient toy queue. The API runs one asyncio process (run.py)."""

import asyncio
from collections import deque
import json
import os
import re
import secrets
from time import monotonic
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field

HOST = "dashabatlenova.karkaskurs.ru"
TOKEN = os.getenv("DASHA_WORKER_TOKEN", "")
MAX_FILE = 1_600_000


def check_host(request: Request):
    if request.headers.get("host") != HOST or not TOKEN:
        raise HTTPException(404)


def worker(request: Request):
    supplied = request.headers.get("authorization", "").encode()
    if not secrets.compare_digest(supplied, f"Bearer {TOKEN}".encode()):
        raise HTTPException(403)


router = APIRouter(prefix="/magic", dependencies=[Depends(check_host)], include_in_schema=False)
queue: asyncio.Queue[str] = asyncio.Queue(maxsize=4)
waiting = {}
working = set()
results = {}
recent = deque()
online_until = 0


class Order(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    mode: Literal["command", "toy"]
    text: str = Field(min_length=1, max_length=100, pattern=r"^[\p{L}\p{N} ,.!?«»'ёЁ-]+$")


def expire(key):
    waiting.pop(key, None)
    working.discard(key)
    results.pop(key, None)


@router.post("/order")
async def order(data: Order, request: Request):
    if request.headers.get("origin") != f"https://{HOST}":
        raise HTTPException(403)
    now = monotonic()
    if online_until < now:
        raise HTTPException(503)
    if not any(char.isalpha() for char in data.text) or re.search(r"\d[\d -]{6,}", data.text):
        raise HTTPException(422)
    client = request.client.host if request.client else ""
    while recent and recent[0][0] < now - 86400:
        recent.popleft()
    if (
        queue.full()
        or len(recent) >= 120
        or len(results) >= 12
        or sum(t > now - 60 and addr == client for t, addr in recent) >= 5
    ):
        raise HTTPException(429)
    recent.append((now, client))
    key = secrets.token_hex(20)
    waiting[key] = data
    queue.put_nowait(key)
    asyncio.get_running_loop().call_later(240, expire, key)
    return {"id": key}


@router.post("/take", dependencies=[Depends(worker)])
async def take():
    global online_until
    online_until = monotonic() + 38
    while True:
        try:
            key = await asyncio.wait_for(queue.get(), 19)
        except TimeoutError:
            return {}
        queue.task_done()
        data = waiting.pop(key, None)
        if data:
            working.add(key)
            online_until = monotonic() + 174
            return {"id": key, **data.model_dump()}


@router.post("/finish/{key}", dependencies=[Depends(worker)])
async def finish(key: str, request: Request):
    if key not in working:
        raise HTTPException(404)
    line, _, model = (await request.body()).partition(b"\n")
    if len(line) > 2048 or len(model) > MAX_FILE or (model and not model.startswith(b"glTF")):
        raise HTTPException(422)
    try:
        moves = json.loads(line)
        if not isinstance(moves, list) or len(moves) > 12:
            raise ValueError
        for move in moves:
            if isinstance(move, str) and re.fullmatch("[a-z]{1,14}", move):
                continue
            if (
                not isinstance(move, list)
                or len(move) != 9
                or not all(isinstance(n, (float, int)) and abs(n) <= 360 for n in move)
            ):
                raise ValueError
    except (ValueError, RecursionError):
        raise HTTPException(422) from None
    working.remove(key)
    results[key] = moves, model
    asyncio.get_running_loop().call_later(70, expire, key)
    return {"ok": True}


@router.get("/status/{key}")
async def status(key: str):
    if key in waiting or key in working:
        return {"ready": False}
    if key not in results:
        raise HTTPException(404)
    moves, model = results[key]
    return {"ready": True, "moves": moves, "model": bool(model)}


@router.get("/model/{key}")
async def model(key: str):
    if key not in results or not results[key][1]:
        raise HTTPException(404)
    return Response(content=results[key][1], media_type="model/gltf-binary")
