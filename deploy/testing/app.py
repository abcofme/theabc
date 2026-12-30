"""Изолированное приложение /test/. Вход по ссылке, без Telegram и платежей."""
import os
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from backend.api.common import get_session
from backend.api.limits import RequestLimits
from backend.api.routers import auth, diary, friends, portrait, profile, reports, tests
from backend.api.security import require_same_origin, validate_twa_data
from backend.database import engine
from backend.database.models import User
from backend.ember import EmberRequest
from deploy.testing import cabinet, guests, guide, values
from deploy.testing.campfire import CampRequest
from deploy.testing.ember import analyze, fireside, schedule
from deploy.testing.invitations import invitation_router
from deploy.testing.pair_cards import card_lifespan, pair_cards_router
from settings import settings

if (
    settings.POSTGRES_HOST != "test-db" or settings.POSTGRES_DB != "theabc_preview"
    or settings.REDIS_HOST != "test-redis" or settings.REDIS_DB != 1 or settings.yookassa_configured
    or settings.TIMEWEB_AI_URL != "http://test-ember:8001/v1"
    or len(os.environ.get("EMBER_SECRET", "")) < 32 or settings.TIMEWEB_AI_TOKEN != os.environ["EMBER_SECRET"]
):
    raise RuntimeError("Нужны отдельная база, сессии и внутренний сервис ИИ")


@asynccontextmanager
async def lifespan(app):
    async with engine.begin() as conn:
        await conn.run_sync(cabinet.schema.create_all)
    async with card_lifespan(app):
        yield


def browser_user(user):
    user.update(auth_provider="browser", avatar_kind="logo")
    return user


async def stand_user(request: Request, session: AsyncSession = Depends(get_session)):
    # Только cookie этого приложения, включая запросы из WebView.
    user = await validate_twa_data(request, auth_header=None, session=session)
    if request.method == "POST" and request.url.path.rstrip("/") == "/api/diary/transcribe":
        await guests.limit(request, "voice", 5, 15, 60)
    return browser_user(user)


app = FastAPI(openapi_url=None, docs_url=None, redoc_url=None, lifespan=lifespan)
app.dependency_overrides[validate_twa_data] = stand_user
app.add_middleware(RequestLimits)
app.include_router(cabinet.router)
app.include_router(guide.router)
app.include_router(invitation_router())
app.include_router(pair_cards_router(None))


@app.get("/api/auth/session")
async def session_info(request: Request, session: AsyncSession = Depends(get_session)):
    result = await auth.browser_session(request, session)
    browser_user(result["user"])
    return result


@app.post("/api/auth/guest", dependencies=[Depends(require_same_origin)])
async def guest_login(request: Request, response: Response, session: AsyncSession = Depends(get_session)):
    try:
        return await session_info(request, session)
    except HTTPException as error:
        if error.status_code != 401:
            raise
    result = await guests.open_guest(request, response, session)
    browser_user(result["user"])
    return result


app.post("/api/auth/logout", dependencies=[Depends(require_same_origin)])(auth.logout)


class ProfileName(BaseModel):
    name: str = Field(max_length=48)


@app.patch("/api/profile/name", dependencies=[Depends(require_same_origin)])
async def change_name(req: ProfileName, user: dict = Depends(validate_twa_data), session: AsyncSession = Depends(get_session)):
    owner = await session.get(User, user["id"])
    name = " ".join(req.name.split())
    if not name or not name.isprintable():
        raise HTTPException(422, "Введи имя или псевдоним.")
    owner.tg_first_name = name
    await session.commit()
    return {"user": browser_user(auth.browser_user_data(owner))}


async def after_change(request: Request, user_data: dict = Depends(validate_twa_data)):
    yield
    if request.method not in {"POST", "PATCH", "DELETE"} and request.url.path != "/api/profile":
        return
    if request.url.path.endswith(("/transcribe", "/rating")):
        return
    schedule(user_data["id"], request.headers.get("X-ABC-Ember-Day"))


app.dependency_overrides[profile.after_change] = after_change
for module in (profile, tests, diary, reports, portrait, friends, values):
    app.include_router(module.router, dependencies=[Depends(after_change)] if module in (diary, tests, values) else [])


@app.get("/api/test-profile")
async def test_profile(
    request: Request,
    user_data: dict = Depends(validate_twa_data),
    session: AsyncSession = Depends(get_session),
):
    user_id = user_data["id"]
    result = await profile.get_profile(user_data=user_data, session=session)
    result["bonuses"] = [bonus for bonus in result["bonuses"] if bonus["kind"] != "install_app"]

    if result["intro"]["has_entry"]:
        schedule(user_id, request.headers.get("X-ABC-Ember-Day"))
    return result


@app.post("/api/ember/links", dependencies=[Depends(require_same_origin)])
async def ember_links(req: EmberRequest, response: Response, user_data: dict = Depends(validate_twa_data)):
    response.headers["Cache-Control"] = "private, no-store"
    return await analyze(user_data["id"], req)


@app.post("/api/campfire", dependencies=[Depends(require_same_origin)])
async def campfire_answer(req: CampRequest, request: Request, user_data: dict = Depends(validate_twa_data)):
    await guests.limit(request, "campfire", 30, 90, 3600)
    return await fireside(user_data["id"], req)


app.mount("/", StaticFiles(directory="/srv/ui", html=True))
