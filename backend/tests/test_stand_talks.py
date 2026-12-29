import unittest
from unittest.mock import AsyncMock

import httpx
from fastapi import FastAPI
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from backend.database.models import Friendship, TrackingLink, User
from deploy.testing import invitations, talks


class StandTalks(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        engine = create_engine("sqlite://")
        self.addCleanup(engine.dispose)
        with engine.begin() as conn:
            conn.exec_driver_sql("PRAGMA foreign_keys=ON")
            for model in (TrackingLink, User, Friendship):
                model.__table__.create(conn)
            talks.schema.create_all(conn)
        self.db = self.enterContext(Session(engine))
        self.db.add_all(User(id=i) for i in (-11, -12, -13))
        self.db.flush()
        self.db.add(Friendship(id=1, user_id=-11, friend_id=-12, status="accepted"))
        self.db.add(Friendship(id=2, user_id=-11, friend_id=-13, status="pending"))
        self.db.commit()
        self.who = -12
        self.async_db = AsyncMock()
        for attr in ("execute", "get", "scalar", "commit"):
            getattr(self.async_db, attr).side_effect = getattr(self.db, attr)
        app = FastAPI()
        app.include_router(invitations.invitation_router())
        app.dependency_overrides[invitations.validate_twa_data] = lambda: {"id": self.who, "auth_provider": "browser"}
        app.dependency_overrides[invitations.get_session] = lambda: self.async_db
        self.api = await self.enterAsyncContext(httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="https://test.local/api/test-friends/talks/",
            headers={"Origin": "https://test.local", "X-ABC-CSRF": "1"},
        ))

    async def save(self, action, code=200, **extra):
        data = {"action": action, "topic": "care", "depth": 1, **extra}
        res = await self.api.post("1", json=data)
        self.assertEqual(res.status_code, code, res.text)
        if code == 200:
            return next(c for c in res.json() if c["depth"] == data["depth"])

    async def test_offer_consent_mutual_answers_and_deletion(self):
        card = await self.save("offer")
        self.assertEqual(card["state"], "offered")
        self.assertTrue(card["sent"])
        await self.save("accept", 403)
        await self.save("pass", 403)
        card = await self.save("answer", answer="  написать  ", focus="care")
        self.assertEqual(card["mine"], "написать")
        self.assertFalse(card["opened"])
        await self.save("answer", answer="написать", focus="care")
        await self.save("answer", 409, answer="заменить", focus="care")
        self.who = -11
        preview = await self.api.get("1")
        self.assertNotIn("написать", preview.text)
        self.assertIsNone(preview.json()[0]["other_focus"])
        await self.save("answer", 409, answer="поговорить", focus="clarity")
        preview = await self.save("accept")
        self.assertFalse(preview["sent"])
        self.assertIsNone(preview["other"])
        self.assertIsNone(preview["other_focus"])
        opened = await self.save("answer", answer="поговорить", focus="clarity")
        self.assertTrue(opened["opened"])
        self.assertEqual(opened["other"], "написать")
        self.assertEqual(opened["other_focus"], "care")
        self.assertTrue((await self.save("offer"))["opened"])
        self.who = -12
        own = (await self.api.get("1")).json()[0]
        self.assertEqual(own["other"], "поговорить")
        self.assertEqual(own["other_focus"], "clarity")
        entry = (await talks.visible(self.async_db, self.who, [1]))[1][0]
        self.assertTrue(entry["opened"])
        self.assertTrue({"mine", "other", "mine_focus", "other_focus"}.isdisjoint(entry))
        self.db.delete(self.db.get(Friendship, 1))
        self.db.commit()
        self.assertIsNone(self.db.scalar(select(talks.talks)))
        self.assertEqual((await self.api.get("1")).status_code, 404)

    async def test_pass_clears_answer_and_each_depth_needs_own_consent(self):
        await self.save("offer")
        await self.save("answer", answer="ждать", focus="pause")
        await self.save("offer", depth=2)
        self.who = -11
        self.assertEqual((await self.save("pass"))["state"], "passed")
        await self.save("accept", depth=2)
        await self.save("answer", 409, answer="тест", focus="pause")
        self.who = -12
        after = await self.save("offer")
        self.assertEqual(after["state"], "passed")
        self.assertIsNone(after["mine"])
        self.assertIsNone(after["mine_focus"])
        self.who = -11
        self.assertEqual((await self.save("accept"))["state"], "accepted")

    async def test_access_and_payload(self):
        self.assertEqual((await self.api.get("2")).status_code, 404)
        invalid = {"action": "offer", "topic": "care", "depth": 2}
        res = await self.api.post("1", json=invalid, headers={"Origin": "https://else.local"})
        self.assertEqual(res.status_code, 403)
        await self.save("offer", 422, draft="запись")
        await self.save("answer", 422, answer="   ", focus="pause")
        await self.save("answer", 422, answer="без метки")
        await self.save("answer", 422, answer="а" * 1001, focus="pause")
        self.who = -13
        self.assertEqual((await self.api.get("1")).status_code, 404)
        await self.save("offer", 404)
        self.who = -11
        self.db.get(User, -12).banned = True
        self.db.commit()
        await self.save("offer", 404)
