"""Проверки основных маршрутов. Сетевые службы не нужны."""
import hmac
import json
import time
import unittest
from unittest.mock import AsyncMock, patch
from urllib.parse import urlencode

import httpx
from fastapi import FastAPI
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from backend.api.routers import cabinet, consultations, friends, invitations, pair_cards
from backend.database import models
from backend.password_auth import BROWSER_USER_ID
from backend.web_auth import SESSION_COOKIE
from settings import settings


ORIGIN = "https://app.local"
PEOPLE = "/api/invitations"
CABINET = "/api/cabinet"
ROOMS = CABINET + "/meetings"
BROWSER = {"Origin": ORIGIN, "X-ABC-Account": str(BROWSER_USER_ID), "X-ABC-CSRF": "1"}


def telegram(uid):
    data = {"auth_date": str(int(time.time())), "user": json.dumps({"id": uid})}
    key = hmac.digest(b"WebAppData", settings.BOT_TOKEN.encode(), "sha256")
    message = "\n".join(f"{k}={v}" for k, v in sorted(data.items()))
    data["hash"] = hmac.digest(key, message.encode(), "sha256").hex()
    return {"Authorization": "Bearer " + urlencode(data)}


class Community(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        engine = create_engine("sqlite://")
        self.addCleanup(engine.dispose)
        with engine.begin() as conn:
            conn.exec_driver_sql("PRAGMA foreign_keys=ON")
            for model in (models.TrackingLink, models.User, models.Friendship, models.CompatibilityReport,
                          models.PersonalityPortrait, models.ContentLog):
                model.__table__.create(conn)
            for table in (models.card_pairs, models.pair_cards, models.pair_talks, models.cabinet_leads,
                          models.cabinet_meetings, models.cabinet_participants, models.cabinet_messages):
                table.create(conn)
        db = self.db = self.enterContext(Session(engine, expire_on_commit=False))
        db.add_all(models.User(id=uid) for uid in (101, 202, BROWSER_USER_ID))
        db.commit()

        def insert(row):
            # В SQLite в отличие от PostgreSQL ключи BIGINT не заполняются автоматически.
            row.id = 1
            db.add(row)

        session = AsyncMock()
        session.add = insert
        for method in ("get", "execute", "scalars", "scalar", "flush", "commit", "delete"):
            getattr(session, method).side_effect = getattr(db, method)

        store = self.store = {}

        async def put(key, value, ex):
            self.assertEqual(ex, 86400)
            store[key] = value.encode()

        redis = AsyncMock()
        redis.set.side_effect = put
        redis.get.side_effect = store.get
        redis.getdel.side_effect = lambda key: store.pop(key, None)
        self.enterContext(patch.object(invitations, "async_redis", redis))
        self.enterContext(patch.object(invitations, "limit"))
        self.enterContext(patch.object(cabinet, "limit"))
        self.enterContext(patch.object(consultations, "limit"))
        self.enterContext(patch("backend.api.security.read_session", return_value=BROWSER_USER_ID))
        self.award = self.enterContext(patch.object(invitations, "award"))
        app = FastAPI()
        for module in (cabinet, invitations, friends, pair_cards):
            app.include_router(module.router)
        app.dependency_overrides[cabinet.get_session] = lambda: session
        self.api = await self.enterAsyncContext(httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url=ORIGIN,
        ))
        self.api.cookies.set(SESSION_COOKIE, "example")

    async def test_cookie_and_telegram_permissions(self):
        for path, data in [(PEOPLE + "/invite", {"role": "friend"}), (CABINET, {"name": "Аня"})]:
            self.assertEqual((await self.api.post(path, json=data)).status_code, 403)
            for bad in [{"X-ABC-CSRF": "0"}, {"Origin": "https://else.local"}]:
                self.assertEqual((await self.api.post(path, headers={**BROWSER, **bad}, json=data)).status_code, 403)
            wrong = {**BROWSER, "X-ABC-Account": "101"}
            self.assertEqual((await self.api.post(path, headers=wrong, json=data)).status_code, 401)
        lead = (await self.api.post(CABINET, headers=telegram(101), json={"name": "Аня"})).json()
        self.assertEqual((await self.api.get(CABINET, headers=BROWSER)).json(), [])
        self.assertEqual((await self.api.get(CABINET, headers=telegram(202))).json(), [])
        path = CABINET + "/" + lead["id"] + "?revision=1"
        self.assertEqual((await self.api.delete(path, headers=BROWSER)).status_code, 404)
        self.assertEqual((await self.api.delete(path, headers=telegram(101))).status_code, 204)

    async def test_invite_to_card_is_single_use_and_answers_are_mutual(self):
        card = {"topic": "care", "depth": 2}
        data = {"role": "partner", "card": card}
        sender = telegram(101)
        invite = (await self.api.post(PEOPLE + "/invite", json=data, headers=sender)).json()
        self.assertIn("community:invite:" + invite["token"], self.store)
        confirm = {**invite, "accept": True}
        response = await self.api.post(PEOPLE + "/resolve", json=confirm, headers=BROWSER)
        self.assertEqual(response.json(), {"id": 101, "status": "accepted", "card": card})
        self.assertEqual((await self.api.post(PEOPLE + "/resolve", json=confirm, headers=telegram(202))).status_code, 410)
        self.award.assert_awaited_once_with(101, "friend_invited")
        self.assertEqual(self.db.scalar(select(models.card_pairs.c.role)), "partner")
        self.assertEqual((await self.api.get("/api/friends", headers=BROWSER)).json()["friends"][0]["id"], 101)
        self.assertEqual((await self.api.get(PEOPLE, headers=BROWSER)).json()["friends"][0]["talks"][0]["depth"], 2)

        path = PEOPLE + "/talks/1"
        self.assertEqual((await self.api.get(path, headers=telegram(202))).status_code, 404)
        reply = {**card, "action": "answer", "focus": "care", "answer": "Свой ответ"}
        self.assertEqual((await self.api.post(path, json=reply, headers=sender)).status_code, 200)
        result = await self.api.post(path, json={**card, "action": "accept"}, headers=BROWSER)
        self.assertIsNone(result.json()[0]["other"])
        result = await self.api.post(path, json={**reply, "answer": "Второй ответ"}, headers=BROWSER)
        self.assertEqual(result.json()[0]["other"], "Свой ответ")
        self.assertEqual((await self.api.delete("/api/friends/101", headers=BROWSER)).status_code, 200)
        self.assertEqual((await self.api.get(path, headers=sender)).status_code, 404)
        self.assertIsNone(self.db.scalar(select(models.pair_talks)))
        self.assertIsNone(self.db.scalar(select(models.card_pairs)))

    async def test_browser_link_cannot_be_substituted_by_a_stand_link(self):
        link = (await self.api.post(PEOPLE + "/invite", headers=BROWSER)).json()
        resolve = PEOPLE + "/resolve"
        self.assertEqual((await self.api.post(resolve, json=link, headers=telegram(101))).status_code, 200)
        self.assertEqual((await self.api.post(resolve, json=link, headers=BROWSER)).status_code, 400)
        key = "community:invite:" + link["token"]
        self.store["test:invite:" + link["token"]] = self.store.pop(key)
        self.assertEqual((await self.api.post(resolve, json=link, headers=telegram(101))).status_code, 410)
        self.store[key] = b"-500:friend"
        self.assertEqual((await self.api.post(resolve, json=link, headers=telegram(101))).status_code, 410)
        self.award.assert_not_awaited()

    async def test_private_booking_and_host_suspension(self):
        form = {"date": "2090-10-10T12:00", "host": "Света", "kind": "private", "title": "Сон"}
        create = await self.api.post(ROOMS, json=form, headers=telegram(101))
        room = ROOMS + "/" + create.json()["id"]
        token = (await self.api.get(room, headers=telegram(101))).json()["token"]
        booking = {"token": token, "alias": "Участник", "consent": True}
        self.assertEqual((await self.api.post(ROOMS + "/book", json=booking, headers=BROWSER)).status_code, 201)
        self.assertEqual((await self.api.get(room, headers=telegram(202))).status_code, 404)
        self.assertNotIn("members", (await self.api.get(room, headers=BROWSER)).json())
        self.db.get(models.User, 101).banned = True
        self.db.commit()
        self.assertEqual((await self.api.get(room, headers=BROWSER)).status_code, 404)
        self.assertEqual((await self.api.get(ROOMS, headers=BROWSER)).json(), [])
