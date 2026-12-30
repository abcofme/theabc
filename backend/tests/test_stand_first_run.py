"""Проверка сессии полигона в нескольких вкладках через обычные HTTP-маршруты."""
import unittest
from unittest.mock import AsyncMock, patch
from uuid import UUID, uuid4

import httpx
from fastapi import FastAPI, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from backend import web_auth
from backend.api.routers import diary
from deploy.testing import guests

ORIGIN = "https://example.test"
RUN = "X-ABC-First-Run"
ACCOUNT = "X-ABC-Account"
ENTRY = {"text": "Первая запись", "date": "2026-12-30", "analyze": False}


class StandFirstRun(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.users, self.store = {}, {}
        self.db = AsyncMock(spec=AsyncSession)
        self.db.get.side_effect = lambda cls, key: self.users.get(key)
        self.db.add.side_effect = lambda user: self.users.update({user.id: user})
        self.db.refresh.side_effect = lambda entry: setattr(entry, "updated_at", entry.created_at)

        async def save(key, value, ex):
            if key.startswith("test:first-run:"):
                self.assertEqual(ex, 7 * 86400)
            self.store[key] = str(value).encode()

        cache = AsyncMock()
        cache.set.side_effect = save
        cache.get.side_effect = self.store.get
        cache.delete.side_effect = self.store.pop
        for module in (guests, web_auth):
            self.enterContext(patch.object(module, "async_redis", cache))
        self.limit = self.enterContext(patch.object(guests, "limit"))
        self.enterContext(patch.object(diary, "award_diary_streak"))
        app = FastAPI()
        app.include_router(guests.router)
        app.include_router(diary.router)
        app.dependency_overrides[guests.get_session] = lambda: self.db
        app.dependency_overrides[diary.validate_twa_data] = guests.stand_user
        self.api = await self.enterAsyncContext(httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url=ORIGIN + "/api/",
            headers={"Origin": ORIGIN, "X-ABC-CSRF": "1"},
        ))
        self.owner = (await self.api.post("auth/guest")).json()["user"]["id"]
        self.users[self.owner].tg_first_name = "Первый профиль"
        self.cookie = self.api.cookies[web_auth.SESSION_COOKIE]
        self.base = {ACCOUNT: str(self.owner)}

    async def start(self, previous=None):
        response = await self.api.post("auth/first-run", headers=previous or self.base)
        self.assertEqual(response.status_code, 200)
        self.assertNotIn("set-cookie", response.headers)
        run_id, user = response.json()["run_id"], response.json()["user"]
        self.assertEqual(str(UUID(run_id, version=4)), run_id)
        self.assertIsNone(user["first_name"])
        self.assertNotEqual(user["id"], self.owner)
        return {RUN: run_id, ACCOUNT: str(user["id"])}

    async def test_repeat_reload_write_and_return_to_original(self):
        first = await self.start()
        second = await self.start(first)
        self.assertNotEqual(first[ACCOUNT], second[ACCOUNT])
        for tab in (first, second, self.base):
            session = await self.api.get("auth/session", headers=tab)
            reload = await self.api.post("auth/guest", headers={RUN: tab[RUN]} if RUN in tab else {})
            self.assertEqual(session.json(), reload.json())
            self.assertNotIn("set-cookie", reload.headers)
            self.assertEqual(session.json()["user"]["id"], int(tab[ACCOUNT]))
            write = await self.api.post("diary", headers=tab, json=ENTRY)
            self.assertEqual(write.status_code, 200)
            for record in self.db.add_all.call_args.args[0]:
                self.assertEqual(record.user_id, int(tab[ACCOUNT]))
        self.assertEqual(self.api.cookies[web_auth.SESSION_COOKIE], self.cookie)
        self.assertEqual(session.json()["user"]["first_name"], "Первый профиль")

    async def test_no_fallback_to_original_or_new_cookie(self):
        first = await self.start()
        for value in ("", "wrong", str(uuid4())):
            tab = {RUN: value, **self.base}
            self.assertEqual((await self.api.get("auth/session", headers=tab)).status_code, 401)
            self.assertEqual((await self.api.post("diary", headers=tab, json=ENTRY)).status_code, 401)
            self.assertEqual((await self.api.post("auth/logout", headers=tab)).status_code, 401)
            response = await self.api.post("auth/guest", headers=tab)
            self.assertEqual(response.status_code, 401)
            self.assertNotIn("set-cookie", response.headers)
        other = await web_auth.create_session(self.owner)
        foreign = {**first, "Cookie": f"{web_auth.SESSION_COOKIE}={other}"}
        self.assertEqual((await self.api.get("auth/session", headers=foreign)).status_code, 401)
        self.assertEqual((await self.api.post("auth/logout", headers=first)).status_code, 401)
        self.assertEqual((await self.api.get("auth/session")).status_code, 200)
        await web_auth.drop_session(self.cookie)
        self.assertEqual((await self.api.post("auth/guest", headers=first)).status_code, 401)
        self.assertEqual(len(self.users), 2)
        self.db.add_all.assert_not_called()

    async def test_expired_or_blocked_run_keeps_primary_session(self):
        first = await self.start()
        self.users[int(first[ACCOUNT])].banned = True
        self.assertEqual((await self.api.get("auth/session", headers=first)).status_code, 401)
        self.users[int(first[ACCOUNT])].banned = False
        self.store.pop(next(key for key in self.store if key.startswith("test:first-run:")))
        self.db.get.reset_mock()
        expired = await self.api.post("auth/guest", headers=first)
        self.assertEqual(expired.status_code, 401)
        self.assertNotIn("set-cookie", expired.headers)
        self.db.get.assert_not_awaited()
        self.assertEqual((await self.api.get("auth/session")).json()["user"]["id"], self.owner)

    async def test_account_guard_csrf_and_rate_limit(self):
        first = await self.start()
        for tab in ({**first, **self.base}, {ACCOUNT: first[ACCOUNT]}, {RUN: first[RUN]}):
            self.assertEqual((await self.api.post("auth/first-run", headers=tab)).status_code, 401)
            self.assertEqual((await self.api.post("diary", headers=tab, json=ENTRY)).status_code, 401)
        for tab in (self.base, first):
            bad = {**tab, "Origin": "https://other.test"}
            self.assertEqual((await self.api.post("auth/first-run", headers=bad)).status_code, 403)
            self.assertEqual((await self.api.post("diary", headers=bad, json=ENTRY)).status_code, 403)
        self.limit.side_effect = HTTPException(429)
        self.assertEqual((await self.api.post("auth/first-run", headers=first)).status_code, 429)
        self.assertEqual(len(self.users), 2)
        self.db.add_all.assert_not_called()
