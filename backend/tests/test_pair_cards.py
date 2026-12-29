import asyncio
import hmac
import json
import os
import time
import unittest
from unittest.mock import AsyncMock, patch
from urllib.parse import urlencode
from uuid import uuid4

import httpx
from fastapi import FastAPI
from sqlalchemy import create_engine, select
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.orm import Session
from sqlalchemy.schema import CreateSchema, DropSchema

from backend.api.routers import friends, pair_cards as production
from backend.database.base import Base
from backend.database.models import CompatibilityReport, Friendship, PersonalityPortrait, TrackingLink, User
from backend.web_auth import SESSION_COOKIE
from deploy.testing import pair_cards as api
from settings import settings


ORIGIN = "https://stand.local"
ROOT = "/api/pair-cards"
DECK = ROOT + "/1/decks/dreams?role=friend"


def client(session, *, live=False):
    app = FastAPI()
    app.include_router(production.router if live else api.pair_cards_router({-11, -12, -13}))
    if live:
        app.include_router(friends.router)

    def user(uid: int = -11):
        return {"id": uid}

    app.dependency_overrides[production.validate_twa_data] = user
    app.dependency_overrides[production.get_session] = session
    return httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url=ORIGIN, headers={"Origin": ORIGIN, "X-ABC-CSRF": "1"},
    )


class PairCards(unittest.IsolatedAsyncioTestCase):
    """Реальные SQL-запросы к отдельной БД в памяти без подключения к сервисам."""

    async def asyncSetUp(self):
        engine = create_engine("sqlite://")
        self.addCleanup(engine.dispose)
        with engine.begin() as conn:
            conn.exec_driver_sql("PRAGMA foreign_keys=ON")
            for model in (TrackingLink, User, Friendship, CompatibilityReport, PersonalityPortrait):
                model.__table__.create(conn)
            api.schema.create_all(conn)
            production.card_pairs.create(conn)
            production.pair_cards.create(conn)
            api.schema.create_all(conn)
        self.db = self.enterContext(Session(engine))
        self.db.add_all(User(id=i) for i in (-11, -12, -13, -14))
        self.db.flush()
        for i, peer in enumerate((-12, -13, -14), 1):
            self.db.add(Friendship(id=i, user_id=-11, friend_id=peer, status="accepted"))
        self.db.commit()

        async def session():
            return self.async_db

        self.async_db = AsyncMock()
        for method in ("execute", "scalar", "commit", "get", "delete"):
            getattr(self.async_db, method).side_effect = getattr(self.db, method)
        self.client = await self.enterAsyncContext(client(session))
        self.live = await self.enterAsyncContext(client(session, live=True))

    async def role(self, value="friend", previous=None, fid=1):
        return await self.client.post(f"{ROOT}/{fid}/role", json={"role": value, "previous": previous})

    async def test_telegram_signature_and_browser_csrf(self):
        self.db.add_all([User(id=101), User(id=202)])
        self.db.flush()
        self.db.add(Friendship(id=4, user_id=101, friend_id=202, status="accepted"))
        self.db.commit()
        app = FastAPI()
        app.include_router(production.router)
        app.dependency_overrides[production.get_session] = lambda: self.async_db
        data = {"auth_date": str(int(time.time())), "user": json.dumps({"id": 101})}
        key = hmac.digest(b"WebAppData", settings.BOT_TOKEN.encode(), "sha256")
        message = "\n".join(f"{k}={v}" for k, v in sorted(data.items()))
        data["hash"] = hmac.digest(key, message.encode(), "sha256").hex()
        telegram = {"Authorization": "Bearer " + urlencode(data)}
        url = ROOT + "/4/decks/dreams?role=friend"
        role = {"role": "friend", "previous": None}
        answer = {"index": 1, "answer": "Да"}
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url=ORIGIN) as web:
            self.assertEqual((await web.post(ROOT + "/4/role", json=role)).status_code, 401)
            self.assertEqual((await web.post(ROOT + "/4/role", headers=telegram, json=role)).status_code, 200)
            self.assertEqual((await web.post(url, headers=telegram, json=answer)).status_code, 200)
            web.cookies.set(SESSION_COOKIE, "example")
            browser = {"X-ABC-Account": "202", "Origin": ORIGIN}
            with patch("backend.api.security.read_session", return_value=202):
                self.assertEqual((await web.post(url, headers=browser, json=answer)).status_code, 403)
                browser["X-ABC-CSRF"] = "1"
                self.assertEqual((await web.post(url, headers=browser, json=answer)).status_code, 200)

    async def test_friend_list_keeps_requests_separate_and_skips_banned_people(self):
        self.db.get(Friendship, 2).status = "pending"
        self.db.get(User, -14).banned = True
        self.db.get(User, -12).photo_url = "private URL"
        self.db.add(User(id=201))
        self.db.flush()
        self.db.add(Friendship(id=5, user_id=201, friend_id=-11, status="pending"))
        self.db.add(PersonalityPortrait(id=1, user_id=-12, content="Личный портрет"))
        self.db.add(CompatibilityReport(id=1, user_id=-11, friend_id=-12, compat_type="friendly",
                                        friend_gender="Женский", my_gender="Мужской", content="Личный анализ"))
        self.db.commit()
        data = (await self.live.get("/api/friends")).json()
        self.assertEqual(len(data["friends"]), 1)
        friend = data["friends"][0]
        self.assertTrue(friend["has_portrait"])
        self.assertEqual(friend["photo_url"], "/api/avatar/-12")
        self.assertEqual(friend["gender"], "Женский")
        self.assertEqual([x["id"] for x in data["incoming_requests"]], [201])
        self.assertEqual([x["id"] for x in data["outgoing_requests"]], [-13])
        self.assertNotIn("Личный", str(data))
        other = (await self.live.get("/api/friends?uid=-12")).json()
        self.assertTrue(other["current_user_has_portrait"])
        self.assertEqual(other["friends"][0]["gender"], "Мужской")

    async def test_real_friendship_and_report_without_test_accounts(self):
        self.db.add_all([User(id=101), User(id=202), User(id=303)])
        self.db.flush()
        self.db.add(Friendship(id=4, user_id=101, friend_id=202, status="accepted"))
        self.db.add(CompatibilityReport(id=1, user_id=202, friend_id=101, compat_type="partner", content="Текст"))
        self.db.commit()
        data = (await self.live.get("/api/friends?uid=101")).json()
        self.assertEqual(data["friends"][0]["friendship_id"], 4)
        self.assertEqual(data["friends"][0]["report_type"], "partner")
        self.assertTrue(data["invite_link"])
        role = {"role": "partner", "previous": None}
        self.assertEqual((await self.live.post(ROOT + "/4/role?uid=303", json=role)).status_code, 404)
        self.assertEqual((await self.live.post(ROOT + "/4/role?uid=101", json=role)).status_code, 200)
        url = ROOT + "/4/decks/trust?role=partner&uid="
        text = {"index": 10, "answer": "Только для нас"}
        self.assertEqual((await self.live.post(url + "101", json=text)).status_code, 200)
        self.assertEqual((await self.live.get(url + "303")).status_code, 404)
        self.assertEqual((await self.client.get(url + "101")).status_code, 403)
        self.assertNotIn(text["answer"], (await self.live.get(url + "202")).text)
        revealed = await self.live.post(url + "202", json={"index": 10, "answer": "Второй"})
        self.assertEqual(revealed.json()["answers"][10]["other"], text["answer"])
        self.assertIsNone(self.db.scalar(select(api.cards)))
        self.assertEqual((await self.live.delete("/api/friends/101?uid=202")).status_code, 200)
        self.assertIsNone(self.db.scalar(select(production.pair_cards)))
        self.assertIsNone(self.db.scalar(select(production.card_pairs)))

    async def test_roles_and_access_are_shared_between_participants_only(self):
        self.assertEqual((await self.client.get(ROOT + "/1")).json(), {"role": None, "decks": {}})
        self.assertEqual((await self.client.get(ROOT)).json(), {"pairs": {}})
        self.assertEqual((await self.client.get(DECK)).status_code, 409)
        self.assertEqual((await self.role()).status_code, 200)
        self.assertEqual((await self.role()).status_code, 200)
        self.assertEqual((await self.role("partner")).status_code, 409)
        self.assertEqual((await self.client.get(ROOT + "/1?uid=-12")).json()["role"], "friend")
        self.assertEqual((await self.client.get(ROOT + "/1?uid=-13")).status_code, 404)
        self.assertEqual((await self.client.get(ROOT + "/3")).status_code, 404)
        self.assertEqual((await self.client.get(ROOT + "?uid=-14")).status_code, 403)
        self.assertEqual((await self.client.get(ROOT + "/1/decks/trust?role=friend")).status_code, 404)
        self.assertEqual((await self.client.get(ROOT + "/1/decks/other?role=friend")).status_code, 404)
        self.assertEqual((await self.client.get(ROOT + "/1/decks/trust?role=partner")).status_code, 409)
        self.assertEqual((await self.role("partner", "friend")).status_code, 200)
        self.assertEqual((await self.client.get(DECK)).status_code, 409)
        self.assertEqual((await self.client.get(ROOT + "/1/decks/trust?role=partner")).status_code, 200)

    async def test_answers_are_revealed_only_on_the_same_card_to_the_same_pair(self):
        await self.role()
        await self.role(fid=2)
        first = {"index": 0, "answer": "  Далёкие моря  "}
        saved = (await self.client.post(DECK, json=first)).json()["answers"]
        self.assertEqual(len(saved), 20)
        self.assertEqual(saved[0], {"mine": "Далёкие моря", "other": None, "waiting": False})
        self.assertEqual((await self.client.post(DECK, json=first)).status_code, 200)
        self.assertEqual((await self.client.post(DECK, json={"index": 0, "answer": "Иначе"})).status_code, 409)
        peer = DECK + "&uid=-12"
        hidden = await self.client.get(peer)
        self.assertEqual(hidden.headers["cache-control"], "private, no-store")
        self.assertNotIn("Далёкие", hidden.text)
        self.assertEqual(hidden.json()["answers"][0], {"mine": None, "other": None, "waiting": True})
        self.assertEqual((await self.client.get(ROOT + "?uid=-12")).json()["pairs"]["1"]["waiting"], 1)
        self.assertEqual((await self.client.get(ROOT + "?uid=-13")).json()["pairs"]["2"]["waiting"], 0)
        self.assertEqual((await self.client.get(DECK + "&uid=-13")).status_code, 404)
        different = await self.client.post(peer, json={"index": 19, "answer": "Лучше в горы"})
        self.assertNotIn("Далёкие", different.text)
        self.assertNotIn("горы", (await self.client.get(DECK)).text)
        mine = await self.client.post(peer.replace("dreams", "everyday"), json={"index": 0, "answer": "Чай"})
        self.assertNotIn("Далёкие", mine.text)
        opened = await self.client.post(peer, json={"index": 0, "answer": "Лес"})
        self.assertEqual(opened.json()["answers"][0], {"mine": "Лес", "other": "Далёкие моря", "waiting": False})
        self.assertEqual((await self.client.get(DECK)).json()["answers"][0]["other"], "Лес")
        self.assertEqual((await self.client.get(ROOT + "?uid=-12")).json()["pairs"]["1"]["waiting"], 0)
        self.assertEqual((await self.client.get(ROOT)).json()["pairs"]["1"]["waiting"], 2)
        result = await self.client.get(ROOT + "/1")
        self.assertEqual(result.json()["decks"]["dreams"], {"mine": 1, "other": 2, "opened": 1})
        self.assertNotIn("горы", result.text)

    async def test_initial_role_preserved_and_hidden_decks_not_counted(self):
        await api.initial_role(self.async_db, 1, "partner")
        await api.initial_role(self.async_db, 1, "friend")
        self.assertEqual((await self.client.get(ROOT + "/1")).json()["role"], "partner")
        for deck in ("trust", "dreams"):
            result = await self.client.post(f"{ROOT}/1/decks/{deck}?role=partner", json={"index": 0, "answer": "Да"})
            self.assertEqual(result.status_code, 200)
        self.assertEqual((await self.client.get(ROOT + "?uid=-12")).json()["pairs"]["1"]["waiting"], 2)
        summary = (await self.role("friend", "partner")).json()
        self.assertNotIn("trust", summary["decks"])
        self.assertEqual(summary["decks"]["dreams"]["mine"], 1)
        self.assertEqual((await self.client.get(ROOT + "?uid=-12")).json()["pairs"]["1"]["waiting"], 1)

    async def test_no_access_on_ban_or_removal_and_no_history_after_new_invitation(self):
        await self.role()
        await self.client.post(DECK, json={"index": 0, "answer": "Прежняя пара"})
        self.db.get(User, -12).banned = True
        self.db.commit()
        self.assertEqual((await self.client.get(ROOT)).json()["pairs"], {})
        self.assertEqual((await self.client.get(DECK)).status_code, 404)
        self.db.get(User, -12).banned = False
        self.db.get(Friendship, 1).status = "pending"
        self.db.commit()
        self.assertEqual((await self.client.get(DECK)).status_code, 404)
        self.db.delete(self.db.get(Friendship, 1))
        self.db.commit()
        self.assertIsNone(self.db.scalar(select(api.cards)))
        self.assertIsNone(self.db.scalar(select(api.pairs)))
        self.db.add(Friendship(id=4, user_id=-12, friend_id=-11, status="accepted"))
        self.db.commit()
        self.assertEqual((await self.role(fid=4)).json()["decks"]["dreams"]["mine"], 0)

    async def test_invalid_submissions(self):
        await self.role()
        for body in [
            {"index": index, "answer": "Да"} for index in (-1, 20, True, "2", 0.1)
        ] + [
            {"index": 0, "answer": text} for text in ("", "  ", "☀" * 1001, "a\0b", False)
        ] + [{"index": 0, "answer": "Нет", "user_id": -12}]:
            self.assertEqual((await self.client.post(DECK, json=body)).status_code, 422)
        result = await self.client.post(DECK, headers={"Origin": "https://other.local"},
                                        json={"index": 0, "answer": "Да"})
        self.assertEqual(result.status_code, 403)
        self.assertIsNone(self.db.scalar(select(api.cards)))


@unittest.skipUnless(os.getenv("RUN_POSTGRES_TESTS") == "1", "Requires PostgreSQL")
class PairConcurrency(unittest.IsolatedAsyncioTestCase):
    async def test_concurrent_first_answer_and_role_selection(self):
        schema = "test_" + uuid4().hex
        engine = create_async_engine(settings.url, connect_args={"server_settings": {"search_path": schema}})
        self.addAsyncCleanup(engine.dispose)
        async with engine.begin() as conn:
            await conn.execute(CreateSchema(schema))
            await conn.run_sync(Base.metadata.create_all)
            await conn.run_sync(api.schema.create_all)

        async def cleanup():
            async with engine.begin() as conn:
                await conn.execute(DropSchema(schema, cascade=True))

        self.addAsyncCleanup(cleanup)
        sessions = async_sessionmaker(engine)
        async with sessions.begin() as session:
            session.add_all([User(id=-11), User(id=-12)])
            await session.flush()
            session.add(Friendship(id=1, user_id=-11, friend_id=-12, status="accepted"))

        async def session_factory():
            async with sessions() as db:
                yield db

        async with client(session_factory, live=True) as web:
            roles = await asyncio.gather(*(
                web.post(ROOT + "/1/role", json={"role": role, "previous": None}) for role in ("friend", "partner")
            ))
            self.assertEqual(sorted(r.status_code for r in roles), [200, 409])
            role = next(r.json()["role"] for r in roles if r.status_code == 200)
            url = ROOT + "/1/decks/dreams?role=" + role
            responses = await asyncio.gather(*(
                web.post(url + "&uid=" + str(uid), json={"index": 1, "answer": text})
                for uid, text in [(-11, "Раз"), (-12, "Два")]
            ))
            self.assertTrue(all(r.status_code == 200 for r in responses))
            self.assertEqual((await web.get(url)).json()["answers"][1],
                             {"mine": "Раз", "other": "Два", "waiting": False})
