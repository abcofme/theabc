"""Integration tests in an isolated PostgreSQL schema. Only external services are mocked."""
import asyncio
import hmac
import json
import os
import time
import unittest
from datetime import datetime, timedelta
from decimal import Decimal
from importlib import import_module
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch
from urllib.parse import urlencode
from uuid import uuid4

from aiogram.types import Update
from alembic.migration import MigrationContext
from alembic.operations import Operations
from fastapi import FastAPI, HTTPException
from httpx import ASGITransport, AsyncClient, Request, Response
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.schema import CreateSchema, DropSchema

from backend import billing, bonuses
from backend.api.routers import admin, admin_gifts, diary, gifts, payments, profile, referral, reports, tests
from backend.database.base import Base
from backend.database.models import (
    AdminGift, Answer, Bonus, Category, DiaryEntry, PartnerAccount, PartnerEarning, PartnerWithdrawal, Payment, PremiumGift,
    Progress, ProgressLog, Question, ReferralAttribution, Result, Test, TokenMovement, TrackingLink, User,
)
from backend.database.patterns.dao import DataAccessObject
from backend.diary_text import format_diary_entry
from backend.integrations.payment import yoo
from backend.pricing import AUTORENEW_TERMS_VERSION, BONUSES, PREMIUM_GIFT_PRICES, PREMIUM_PERIOD_DAYS, PREMIUM_PRICE
from backend.referrals import capture_referral
from backend.scheduler import diary_reminders, subscriptions
from backend.telegram.middlewares.user import UserMiddleware
from deploy.backfill_bot_chats import backfill
from settings import settings


@unittest.skipUnless(os.getenv("RUN_POSTGRES_TESTS") == "1", "Requires PostgreSQL")
class PostgresFlows(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        schema = "test_" + uuid4().hex
        engine = create_async_engine(settings.url, connect_args={"server_settings": {"search_path": schema, "timezone": "UTC"}})
        self.addAsyncCleanup(engine.dispose)
        async with engine.begin() as conn:
            await conn.execute(CreateSchema(schema))
            await conn.run_sync(Base.metadata.create_all)

        async def cleanup():
            async with engine.begin() as conn:
                await conn.execute(DropSchema(schema, cascade=True))

        self.addAsyncCleanup(cleanup)
        self.sessions = async_sessionmaker(engine, expire_on_commit=False)
        async with self.sessions.begin() as db:
            db.add_all([User(id=1), User(id=2)])

        async def session():
            async with self.sessions() as db:
                yield db

        self.user_id = 1
        self.app = app = FastAPI()
        for module in (admin, admin_gifts, diary, gifts, payments, profile, referral, tests):
            app.include_router(module.router)
        app.dependency_overrides[payments.get_session] = session
        app.dependency_overrides[payments.validate_twa_data] = lambda: {"id": self.user_id}
        self.client = AsyncClient(transport=ASGITransport(app=app), base_url="https://app.example.org")
        self.addAsyncCleanup(self.client.aclose)
        self.enterContext(patch.multiple(settings, ACCOUNT_ID="test", SECRET_KEY="test", YOOKASSA_AUTORENEW=False,
                                         WEB_APP_URL="https://example.org/", PAYMENT_RETURN_URL=None))
        self.notify = self.enterContext(patch("backend.telegram.notify.notify", new_callable=AsyncMock, return_value=True))
        self.create = self.enterContext(patch.object(yoo, "_create", new_callable=AsyncMock, return_value=SimpleNamespace(
            id="order", confirmation=SimpleNamespace(confirmation_url="https://pay.example.org/order")
        )))
        self.check = self.enterContext(patch.object(payments, "_check_payment", new_callable=AsyncMock))

    async def test_ember_only_uses_own_entries_in_last_seven_days(self):
        from backend import ember

        day = datetime(2026, 12, 3).date()
        async with self.sessions.begin() as db:
            for user, age, text in [(1, 0, "Сегодня"), (1, 6, "Начало недели"), (1, 7, "Позапрошлая неделя"),
                                    (2, 1, "Другой профиль"), (1, -1, "Завтрашняя запись")]:
                db.add(DiaryEntry(user_id=user, date=day - timedelta(days=age), event=text, reaction="", portrait_match_score=0))
            db.add(DiaryEntry(user_id=1, date=day, event="Без ответа", reaction=""))
            db.add(DiaryEntry(user_id=1, date=day, event="Нужны подробности", reaction="", portrait_match_score=-1))
        with patch.object(ember, "async_session", self.sessions):
            batch = await ember.load_week(1, day)
            sample = await ember.load_week(1, day, include_unanswered=True)
        self.assertEqual([e["text"] for e in batch["entries"]], ["Сегодня", "Начало недели"])
        self.assertEqual([e["text"] for e in sample["entries"]], ["Без ответа", "Сегодня", "Начало недели"])

    async def test_bot_chat_is_remembered_without_opening_app_or_resetting_preferences(self):
        async def message(user_id, chat_type="private", **payload):
            event = Update.model_validate({"update_id": 1, "message": {
                "message_id": 1, "date": 1797500000,
                "from": {"id": user_id, "first_name": "Саша", "is_bot": False},
                "chat": {"type": chat_type, "id": user_id if chat_type == "private" else -100},
                **payload,
            }})
            async with self.sessions() as db:
                data = {"dao": DataAccessObject(db), "event_from_user": event.message.from_user,
                        "event_chat": event.message.chat}
                await UserMiddleware()(AsyncMock(), event, data)
                return data["user"]

        new_user = await message(3, text="/start")
        self.assertTrue(new_user.has_started_bot and new_user.diary_reminders)
        self.assertFalse(new_user.has_opened_app)
        self.assertFalse((await message(4, "group", text="/start")).has_started_bot)
        self.assertFalse((await message(1, write_access_allowed={"from_request": True})).has_started_bot)
        async with self.sessions.begin() as db:
            user = await db.get(User, 1)
            user.diary_reminders = False
            user.has_opened_app = True
        self.assertTrue((await message(1, text="/start login_example")).has_started_bot)
        returning = await message(1, "group", text="Привет")
        self.assertTrue(returning.has_started_bot)
        self.assertFalse(returning.diary_reminders)

    async def test_diary_reminders_include_first_time_and_inactive_chats_only_when_due(self):
        now = datetime(2026, 12, 16, 22)
        today = (now + timedelta(hours=3)).date()
        async with self.sessions.begin() as db:
            (await db.get(User, 1)).has_started_bot = True
            (await db.get(User, 2)).has_opened_app = True  # Только Mini App.
            db.add_all([
                User(id=3, has_started_bot=True, has_opened_app=True),
                User(id=4, has_started_bot=True),
                User(id=5, has_started_bot=True, diary_reminders=False),
                User(id=6, has_started_bot=True, banned=True),
                User(id=-1, has_started_bot=True),
                User(id=7, has_started_bot=True, has_opened_app=True),
                User(id=8, has_started_bot=True, has_opened_app=True),
            ])
            await db.flush()
            for user_id, days_ago in [(3, 90), (3, 91), (4, 0), (4, 3), (7, 1)]:
                db.add(DiaryEntry(user_id=user_id, date=today - timedelta(days=days_ago), event="День", reaction=""))
        with (
            patch.object(diary_reminders, "async_session", self.sessions),
            patch.object(diary_reminders, "datetime") as clock,
            patch.object(diary_reminders, "notify", side_effect=[False, True, True, True]) as send,
        ):
            clock.utcnow.return_value = now
            await diary_reminders.diary_reminders()
        self.assertCountEqual([call.args[0] for call in send.await_args_list], [1, 3, 7, 8])
        for call in send.await_args_list:
            self.assertEqual(call.kwargs["query"], "tab=diary")

    async def test_link_disables_diary_reminders_only_on_first_direct_referral(self):
        now = datetime(2026, 12, 25, 12)
        async with self.sessions.begin() as db:
            (await db.get(User, 1)).created_at = now - timedelta(days=1)
            db.add_all([
                PartnerAccount(user_id=1, enabled=True),
                TrackingLink(name="Канал", code="normal", partner_id=1),
                TrackingLink(name="Акция", code="promo", partner_id=1, diary_reminders_off_by_default=True),
                User(id=3, created_at=now), User(id=4, created_at=now),
                User(id=5, created_at=now + timedelta(minutes=1)),
            ])
            await db.flush()
            await capture_referral(db, await db.get(User, 3), "partner_promo", now=now)
            await capture_referral(db, await db.get(User, 4), "partner_normal", now=now)
            await capture_referral(db, await db.get(User, 5), "friend_3", now=now + timedelta(minutes=1))

        async with self.sessions() as db:
            self.assertFalse((await db.get(User, 3)).diary_reminders)
            self.assertTrue((await db.get(User, 4)).diary_reminders)
            self.assertTrue((await db.get(User, 5)).diary_reminders)

        self.user_id = 3
        response = await self.client.patch("/api/settings", json={"diary_reminders": True})
        self.assertEqual(response.status_code, 200)
        async with self.sessions.begin() as db:
            user = await db.get(User, 3)
            await capture_referral(db, user, "partner_promo", now=now + timedelta(hours=1))
            self.assertTrue(user.diary_reminders)

    async def test_bot_chat_backfill_uses_history_and_preserves_opt_out(self):
        redis = AsyncMock()
        redis.exists.side_effect = lambda key: key == "context:2"
        async with self.sessions.begin() as db:
            (await db.get(User, 1)).created_at = datetime(2026, 9, 1)
            user = await db.get(User, 2)
            user.created_at = datetime(2026, 12, 1)
            user.diary_reminders = False
            db.add_all([User(id=3, created_at=datetime(2026, 12, 1)), User(id=-1, created_at=datetime(2026, 9, 1))])
            self.assertEqual(await backfill(db, redis), 2)
            self.assertEqual(await backfill(db, redis), 0)
        async with self.sessions() as db:
            self.assertCountEqual(list(await db.scalars(select(User.id).where(User.has_started_bot))), [1, 2])
            self.assertFalse((await db.get(User, 2)).diary_reminders)

    async def test_diary_single_text_and_legacy_fields(self):
        day = "2026-12-01"
        for payload in ({"text": "  "}, {"text": "x" * 25000}, {"reaction": "Обида"}):
            result = await self.client.post("/api/diary", json={"date": day, **payload})
            self.assertIn(result.status_code, (400, 413))
        old = await self.client.post("/api/diary", json={"date": day, "event": "Встреча", "reaction": "Радость"})
        url = f"/api/diary/{old.json()['id']}"
        entry = (await self.client.get(url)).json()
        self.assertEqual(format_diary_entry(entry["event"], entry["reaction"]), "Событие: Встреча\nРеакция: Радость")
        text = "Мне позвонили.\n\nЯ обрадовалась."
        changed = await self.client.patch(url, json={"text": text})
        self.assertEqual(changed.status_code, 200)
        created = await self.client.post("/api/diary", json={"date": day, "text": text})
        self.assertEqual(created.status_code, 200)
        entries = (await self.client.get(f"/api/diary/overview?today={day}")).json()["entries"]
        self.assertEqual(len(entries), 2)
        for entry in entries:
            self.assertEqual(format_diary_entry(entry["event"], entry["reaction"]), f"Запись: {text}")

    async def test_diary_dialogue_question_is_separate_and_legacy_clients_still_work(self):
        question = "Какой момент дня тебе особенно запомнился?"
        payload = {"date": "2026-12-01", "text": "Первая прогулка в снегопад.", "analyze": False,
                   "dialogue_question": question}
        with patch.object(diary, "_start_reaction_analysis") as ai:
            for expected in (None, {"dialogue": question}):
                data = payload.copy()
                if expected is None:
                    del data["dialogue_question"]
                response = await self.client.post("/api/diary", json=data)
                self.assertEqual(response.status_code, 200)
                created = response.json()
                self.assertFalse(created["analysis_started"])
                stored = (await self.client.get(f"/api/diary/{created['id']}")).json()
                for entry in (created["entry"], stored):
                    self.assertEqual(entry["journey"], expected)
                    self.assertEqual(entry["event"], payload["text"])
                    self.assertEqual(entry["reaction"], "")
            for invalid, status in (("", 400), ("  ", 400), ("я" * 601, 413)):
                response = await self.client.post("/api/diary", json=payload | {"dialogue_question": invalid})
                self.assertEqual(response.status_code, status)
            ai.assert_not_awaited()
        async with self.sessions() as db:
            self.assertEqual(await db.scalar(select(func.count(DiaryEntry.id))), 2)

    async def test_guided_diary_retry_and_personal_step_without_analysis(self):
        from backend.api.routers import guide

        self.app.include_router(guide.router)
        payload = {"date": "2026-12-01", "text": "Первая прогулка.", "analyze": False,
                   "guide_run": str(uuid4()), "dialogue_question": "Что сегодня запомнилось?"}
        with patch.object(diary, "_start_reaction_analysis") as ai:
            creates = await asyncio.gather(*(self.client.post("/api/diary", json=payload) for _ in range(2)))
            entry, duplicate = [r.json()["entry"] for r in creates]
            self.assertEqual(entry["id"], duplicate["id"])
            addition = await self.client.post(f"/api/diary/{entry['id']}/addition",
                                              json={"text": "За городом.", "analyze": False})
            self.assertFalse(addition.json()["analysis_started"])
            ai.assert_not_awaited()

        url = f"/api/guide/step/{entry['id']}"
        plan = {"action": "plan", "step": "Выйти на прогулку.", "version": addition.json()["entry"]["version"]}
        self.user_id = 2
        self.assertEqual((await self.client.post(url, json=plan)).status_code, 404)
        self.assertFalse((await self.client.get("/api/profile")).json()["intro"]["has_entry"])
        self.user_id = 1
        planned = (await self.client.post(url, json=plan)).json()
        intro = (await self.client.get("/api/profile")).json()["intro"]
        self.assertTrue(intro["has_entry"] and intro["has_step"] and intro["pending_step"])
        self.assertFalse(intro["has_outcome"])
        finish = {"action": "finish", "outcome": "Хочу повторить", "version": planned["version"]}
        self.assertEqual((await self.client.post(url, json=finish)).status_code, 409)
        attempt = await self.client.post(url, json={"action": "attempt", "version": planned["version"]})
        overview = await self.client.get("/api/diary/overview?today=2026-12-20&include_pending_step=true")
        self.assertTrue(overview.json()["pending_step"]["journey"]["attempted"])
        self.assertEqual((await self.client.post(url, json=finish)).status_code, 409)
        finish["version"] = attempt.json()["version"]
        self.assertEqual((await self.client.post(url, json=finish)).status_code, 200)
        intro = (await self.client.get("/api/profile")).json()["intro"]
        self.assertTrue(intro["has_outcome"])
        self.assertFalse(intro["pending_step"])
        async with self.sessions() as db:
            self.assertEqual(await db.scalar(select(func.count(DiaryEntry.id))), 1)

    async def test_diary_test_focus_and_step_survive_the_week_without_extra_entries_or_debits(self):
        async with self.sessions.begin() as db:
            db.add(Category(id=1, name="Привычки", price=0, description=""))
            await db.flush()
            db.add(Test(id=6, category_id=1, name="Запас сил"))
            await db.flush()
            db.add(Question(id=1, test_id=6, name="Вопрос", answers=[Answer(id=1, name="Да", value=0)]))
            db.add(Result(test_id=6, range_from=0, range_to=5, name="Результат"))
            (await db.get(User, 1)).balance = 100
        result = await self.client.post("/api/tests/6/submit", json={"answer_ids": [1]})
        prompts = result.json()["diary_questions"]
        self.assertEqual(len(set(prompts)), 4)
        profile = (await self.client.get("/api/profile")).json()
        self.assertEqual(profile["categories"][0]["tests"][0]["diary_questions"], prompts)
        focus = {"test_id": 6, "question": prompts[0]}
        payload = {"date": "2026-12-01", "text": "Встреча затянулась. Мне было досадно.", "focus": focus}
        forged = payload | {"focus": focus | {"question": "Свой текст"}}
        self.assertEqual((await self.client.post("/api/diary", json=forged)).status_code, 409)
        self.user_id = 2
        self.assertEqual((await self.client.post("/api/diary", json=payload)).status_code, 409)
        self.user_id = 1
        with patch.object(diary, "_start_reaction_analysis") as ai:
            free = (await self.client.post("/api/diary", json=payload | {"analyze": False})).json()
            ai.assert_not_awaited()
            self.assertEqual(free["entry"]["journey"], focus)
            self.assertEqual(free["entry"]["event"], payload["text"])
            self.assertEqual(free["entry"]["reaction"], "")
            await self.client.delete(f"/api/diary/{free['id']}")

        async def answer(user_id, entry_id, session):
            entry = await session.get(DiaryEntry, entry_id)
            entry.portrait_match_score = 80
            entry.portrait_match_explanation = (
                "## Могу предложить попробовать\n**Сделай паузу.**\n\n"
                "## Что проверить после\n*Что изменилось?*\n\nДо завтра."
            )
            await session.commit()
            return True

        with patch.object(diary, "_start_reaction_analysis", answer):
            created = (await self.client.post("/api/diary", json=payload)).json()
        url = f"/api/diary/{created['id']}"
        entry = (await self.client.get(url)).json()
        self.assertEqual(entry["suggestion"], {"step": "Сделай паузу.", "check": "Что изменилось?"})
        action = {"action": "take", "fit": "Похоже", "energy": "Меньше", "version": entry["version"]}
        self.user_id = 2
        self.assertEqual((await self.client.post(url + "/reflection", json=action)).status_code, 404)
        self.user_id = 1
        resp = await self.client.post(url + "/reflection", json=action)
        self.assertEqual(resp.status_code, 200)
        self.assertEqual((await self.client.post(url + "/reflection", json=action)).status_code, 409)
        overview = "/api/diary/overview?today=2026-12-20&include_pending_step=true"
        self.user_id = 2
        self.assertIsNone((await self.client.get(overview)).json()["pending_step"])
        self.user_id = 1
        data = (await self.client.get(overview)).json()
        self.assertEqual(data["entries"], [])
        self.assertNotIn("branch", data)
        self.assertEqual(data["pending_step"]["id"], entry["id"])
        self.assertEqual(data["pending_step"]["journey"], entry["suggestion"])
        finish = {"action": "finish", "outcome": "Без перемен", "version": data["pending_step"]["version"]}
        done = (await self.client.post(url + "/reflection", json=finish)).json()
        self.assertEqual(done["journey"]["fit"], "Похоже")
        self.assertEqual(done["journey"]["outcome"], "Без перемен")
        self.assertIsNone((await self.client.get(overview)).json()["pending_step"])
        async with self.sessions() as db:
            self.assertEqual((await db.get(User, 1)).balance, profile["balance"])
            self.assertEqual(await db.scalar(select(func.count()).select_from(DiaryEntry)), 1)
        await self.client.delete(url)
        self.assertEqual((await self.client.get(url)).status_code, 404)

    async def test_streak_tracks_saves_and_does_not_spend_the_new_reward(self):
        async with self.sessions.begin() as db:
            (await db.get(User, 1)).balance = 14
        params = {"today": "2026-12-18", "timezone": "Europe/Moscow"}
        payload = {"timezone": params["timezone"], "text": "Воспоминание", "date": "2025-01-01"}
        with patch.object(diary, "datetime", wraps=datetime) as clock, patch.object(diary, "_start_reaction_analysis") as ai:
            clock.utcnow.return_value = datetime(2026, 12, 16, 20, 45)
            # Три даты событий за один вечер дают один день в серии.
            for day in ("2026-12-14", "2026-12-15", "2026-12-16"):
                result = await self.client.post("/api/diary", json=payload | {"date": day})
                self.assertEqual(result.status_code, 200)
            async with self.sessions() as db:
                self.assertEqual((await db.get(User, 1)).balance, 14)
            # Полночь в Москве, затем ещё один день.
            clock.utcnow.return_value = datetime(2026, 12, 16, 21)
            await self.client.post("/api/diary", json=payload)
            clock.utcnow.return_value = datetime(2026, 12, 17, 21)
            saved = (await self.client.post("/api/diary", json=payload)).json()
            self.assertFalse(saved["analysis_started"])
            ai.assert_not_awaited()

        for path in ("/api/diary/overview", "/api/profile/stats"):
            result = (await self.client.get(path, params=params)).json()
            self.assertEqual((result["streak"], result["best_streak"], result["streak_today"]), (3, 3, True))
        async with self.sessions() as db:
            self.assertEqual((await db.get(User, 1)).balance, 17)
            rewards = [b for b in await bonuses.bonus_list(db, 1) if b.get("streak_days")]
            self.assertEqual([(b["streak_days"], b["amount"]) for b in rewards], [(3, 3), (7, 8), (14, 17), (30, 33)])
            self.assertEqual([b["kind"] for b in rewards if b["new"] and b["done"]], ["diary_streak:3"])
        await self.client.post("/api/bonuses/seen", json={"kinds": ["diary_streak:3"]})
        await self.client.delete(f"/api/diary/{saved['id']}")
        overview = (await self.client.get("/api/diary/overview", params=params)).json()
        self.assertEqual((overview["streak"], overview["streak_today"]), (2, False))
        with patch.object(diary, "datetime", wraps=datetime) as clock:
            clock.utcnow.return_value = datetime(2026, 12, 17, 22)
            await self.client.post("/api/diary", json=payload)
        async with self.sessions() as db:
            self.assertEqual((await db.get(User, 1)).balance, 17)
            self.assertFalse(any(b["new"] for b in await bonuses.bonus_list(db, 1)))

    async def test_concurrent_entries_credit_each_reached_streak_threshold_once(self):
        now = datetime(2026, 12, 16, 12)
        async with self.sessions.begin() as db:
            for days_ago in range(1, 30):
                db.add(DiaryEntry(user_id=1, created_at=now - timedelta(days=days_ago),
                                  date=now.date(), event="Событие", reaction=""))
        with patch.object(diary, "datetime", wraps=datetime) as clock:
            clock.utcnow.return_value = now
            payload = {"date": now.date().isoformat(), "timezone": "UTC", "text": "Сегодня"}
            responses = await asyncio.gather(*(self.client.post("/api/diary", json=payload) for _ in range(3)))
            self.assertTrue(all(r.status_code == 200 for r in responses))
        async with self.sessions() as db:
            self.assertEqual((await db.get(User, 1)).balance, 61)
            self.assertEqual((await db.get(User, 2)).balance, 0)
            self.assertCountEqual(await db.scalars(select(Bonus.amount)), [3, 8, 17, 33])
            self.assertCountEqual(await db.scalars(select(TokenMovement.amount)), [3, 8, 17, 33])

    async def test_admin_leaf_grants_are_additive_and_safe_to_retry(self):
        async with self.sessions.begin() as db:
            (await db.get(User, 1)).admin = True
            user = await db.get(User, 2)
            user.username = "Demo_name"
            user.balance = 41
            user.premium_until = datetime(2099, 1, 1)

        lookup = {"username_or_id": " @demo_name "}
        target = (await self.client.post("/api/admin/access-target", json=lookup)).json()
        self.assertEqual((target["id"], target["balance"]), ("2", 41))
        url = "/api/admin/grant-leaves"
        request = {**lookup, "expected_id": target["id"], "amount": 500, "grant_id": str(uuid4())}
        responses = await asyncio.gather(*(self.client.post(url, json=request) for _ in range(2)))
        self.assertCountEqual([r.json()["credited"] for r in responses], [True, False])
        self.assertTrue(all(r.json()["target"]["balance"] == 541 for r in responses))
        for changes in ({"amount": 100}, {"username_or_id": "1", "expected_id": "1"}):
            self.assertEqual((await self.client.post(url, json=request | changes)).status_code, 409)

        # Отдельные подтверждения с одинаковой суммой должны зачислиться оба.
        responses = await asyncio.gather(*(self.client.post(url, json=request | {"grant_id": str(uuid4())})
                                           for _ in range(2)))
        self.assertTrue(all(r.json()["credited"] for r in responses))
        async with self.sessions() as db:
            user = await db.get(User, 2)
            self.assertEqual((user.balance, user.premium_until), (1541, datetime(2099, 1, 1)))
            movements = (await db.scalars(select(TokenMovement))).all()
            self.assertEqual([(m.user_id, m.granted_by, m.kind, m.amount) for m in movements], [(2, 1, "bonus", 500)] * 3)
            self.assertEqual(await db.scalar(select(func.count()).select_from(Payment)), 0)
            self.assertEqual(await db.scalar(select(func.count()).select_from(Bonus)), 0)

    async def test_admin_leaf_grant_checks_access_recipient_and_amount(self):
        url = "/api/admin/grant-leaves"
        request = {"username_or_id": "2", "expected_id": "2", "amount": 5, "grant_id": str(uuid4())}
        self.assertEqual((await self.client.post(url, json=request)).status_code, 403)
        async with self.sessions.begin() as db:
            user = await db.get(User, 1)
            user.admin = user.banned = True
            (await db.get(User, 2)).balance = 2**31 - 5
            db.add(User(id=-1))
        self.assertEqual((await self.client.post(url, json=request)).status_code, 403)
        async with self.sessions.begin() as db:
            (await db.get(User, 1)).banned = False
        for amount in (0, -1, 1.5, True, "5", 2**31, 5):
            result = await self.client.post(url, json=request | {"amount": amount})
            self.assertEqual(result.status_code, 422)
        self.assertEqual((await self.client.post(url, json=request | {"expected_id": "1"})).status_code, 409)
        self.assertEqual((await self.client.post(url, json=request | {"username_or_id": "3"})).status_code, 404)
        async with self.sessions() as db:
            self.assertEqual((await db.get(User, 2)).balance, 2**31 - 5)
            self.assertEqual(await db.scalar(select(func.count()).select_from(TokenMovement)), 0)
        result = await self.client.post(url, json=request | {"username_or_id": "-1", "expected_id": "-1"})
        self.assertEqual(result.json()["target"]["balance"], 5)

    async def test_retrying_an_old_grant_after_exchange_cannot_credit_it_again(self):
        grant_id = uuid4()
        async with self.sessions.begin() as db:
            (await db.get(User, 1)).admin = True
            (await db.get(User, 2)).balance = 17
            db.add(TokenMovement(user_id=2, granted_by=1, grant_id=grant_id, kind="bonus",
                                 amount_before_exchange=500, amount=17))
        request = {"username_or_id": "2", "expected_id": "2", "amount": 500, "grant_id": str(grant_id)}
        response = await self.client.post("/api/admin/grant-leaves", json=request)
        self.assertFalse(response.json()["credited"])
        self.assertEqual(response.json()["target"]["balance"], 17)

    async def test_bonus_once_under_concurrency_and_after_retake(self):
        with patch.object(bonuses, "async_session", self.sessions):
            for kind, amount in BONUSES.items():
                results = await asyncio.gather(*(bonuses.award(1, kind) for _ in range(5)))
                self.assertCountEqual(results, [amount, 0, 0, 0, 0])
        async with self.sessions.begin() as db:
            db.add(Category(id=1, name="Тесты", price=0, description=""))
            db.add(Test(id=1, category_id=1, name="Тест", questions=[
                Question(id=i, name=str(i), answers=[Answer(id=i, name="Да", value=1)]) for i in (1, 2)
            ]))
        details = (await self.client.get("/api/tests/1")).json()
        self.assertEqual(details["bonus"], {"amount": 17, "answers_per_leaf": 3, "carried_answers": 0, "first_test": True})
        url = "/api/tests/1/submit"
        responses = await asyncio.gather(*(self.client.post(url, json={"answer_ids": [1, 2]}) for _ in range(3)))
        self.assertCountEqual(
            [(r.json()["saved"], r.json()["first_test"], r.json()["bonus_amount"]) for r in responses],
            [(True, True, 17), (False, False, 0), (False, False, 0)],
        )
        self.assertEqual((await self.client.delete("/api/tests/1/progress")).status_code, 200)
        retake = await self.client.post(url, json={"answer_ids": [1, 2]})
        self.assertTrue(retake.json()["saved"])
        self.assertFalse(retake.json()["first_test"])
        self.assertEqual(retake.json()["bonus_amount"], 0)
        async with self.sessions() as db:
            self.assertEqual((await db.get(User, 1)).balance, sum(BONUSES.values()) + 17)
            for table in (Bonus, TokenMovement):
                self.assertEqual(await db.scalar(select(func.count()).select_from(table)), len(BONUSES) + 1)

    async def test_only_one_of_two_different_tests_unlocks_diary_answers(self):
        async with self.sessions.begin() as db:
            db.add(Category(id=1, name="Тесты", price=0, description=""))
            for i in (1, 2):
                db.add(Test(id=i, category_id=1, name=str(i), questions=[
                    Question(id=i, name=str(i), answers=[Answer(id=i, name="Да", value=1)])
                ]))
        responses = await asyncio.gather(*(
            self.client.post(f"/api/tests/{i}/submit", json={"answer_ids": [i]}) for i in (1, 2)
        ))
        self.assertTrue(all(r.json()["saved"] for r in responses))
        self.assertCountEqual(
            [(r.json()["first_test"], r.json()["bonus_amount"]) for r in responses],
            [(True, 17), (False, 0)],
        )
        async with self.sessions() as db:
            user = await db.get(User, 1)
            self.assertEqual((user.balance, user.test_answer_remainder), (17, 1))
            self.assertCountEqual(await db.scalars(select(TokenMovement.amount)), [17])

    async def test_first_test_replaces_question_bonus_and_survives_reset(self):
        async with self.sessions.begin() as db:
            db.add(Category(id=1, name="Тесты", price=0, description=""))
            for test_id, ids in [(1, [1, 2, 3]), (2, [4, 5]), (3, [])]:
                db.add(Test(id=test_id, category_id=1, name=str(test_id), questions=[
                    Question(id=i, name=str(i), answers=[Answer(id=i, name="Да", value=1)]) for i in ids
                ]))
        async with self.sessions() as db:
            pending = [b for b in await bonuses.bonus_list(db, 1) if b.get("test_id")]
            self.assertEqual([b["test_id"] for b in pending], [1, 2])
            self.assertTrue(all(b["first_test"] and b["amount"] == 17 and b["answers_per_leaf"] == 3 for b in pending))
        self.assertIsNone((await self.client.get("/api/tests/3")).json()["bonus"])
        invalid = await self.client.post("/api/tests/1/submit", json={"answer_ids": [1]})
        self.assertEqual(invalid.status_code, 422)
        first = (await self.client.post("/api/tests/2/submit", json={"answer_ids": [4, 5]})).json()
        self.assertEqual((first["first_test"], first["bonus_amount"]), (True, 17))
        await self.client.delete("/api/tests/2/progress")
        self.assertIsNone((await self.client.get("/api/tests/2")).json()["bonus"])
        details = (await self.client.get("/api/tests/1")).json()
        self.assertEqual(details["bonus"], {"amount": 1, "answers_per_leaf": 3, "carried_answers": 0, "first_test": False})
        async with self.sessions() as db:
            listed = [b for b in await bonuses.bonus_list(db, 1) if b.get("test_id")]
            self.assertEqual([(b["amount"], b["done"]) for b in listed], [(1, False), (17, True)])
            self.assertFalse(any(b.get("first_test") for b in listed))
        second = (await self.client.post("/api/tests/1/submit", json={"answer_ids": [1, 2, 3]})).json()
        self.assertEqual((second["first_test"], second["bonus_amount"]), (False, 1))
        async with self.sessions() as db:
            self.assertEqual((await db.get(User, 1)).balance, 18)
            self.assertCountEqual(await db.scalars(select(Bonus.amount)), [17, 1])

    async def test_whole_leaves_carry_between_new_tests_and_survive_retakes(self):
        async with self.sessions.begin() as db:
            db.add(Category(id=1, name="Тесты", price=0, description=""))
            for test_id, count in [(1, 2), (2, 2), (3, 20), (4, 20), (5, 20)]:
                db.add(Test(id=test_id, category_id=1, name=str(test_id), questions=[
                    Question(name=str(i), answers=[Answer(id=test_id * 100 + i, name="Да", value=1)])
                    for i in range(count)
                ]))

        async def submit(test_id, count):
            payload = {"answer_ids": [test_id * 100 + i for i in range(count)]}
            result = (await self.client.post(f"/api/tests/{test_id}/submit", json=payload)).json()
            return result["bonus_amount"]

        self.assertEqual(await submit(1, 2), 17)
        self.assertEqual(await submit(2, 2), 0)  # За первый тест ответы не переносятся.
        await self.client.delete("/api/tests/2/progress")
        self.assertEqual(await submit(2, 2), 0)
        preview = (await self.client.get("/api/tests/3")).json()["bonus"]
        self.assertEqual((preview["amount"], preview["carried_answers"]), (7, 2))
        account = (await self.client.get("/api/profile")).json()
        self.assertEqual(account["balance"], 17)
        self.assertEqual([b["amount"] for b in account["bonuses"] if b.get("test_id") == 3], [7])
        self.assertEqual(await submit(3, 20), 7)
        self.assertCountEqual(await asyncio.gather(submit(4, 20), submit(5, 20)), [7, 6])
        async with self.sessions() as db:
            user = await db.get(User, 1)
            self.assertEqual((user.balance, user.test_answer_remainder), (37, 2))
            self.assertCountEqual(await db.scalars(select(TokenMovement.amount)), [17, 7, 7, 6])
            self.assertEqual((await db.get(User, 2)).test_answer_remainder, 0)

    async def test_existing_test_rewards_without_progress_prevent_a_second_first_bonus(self):
        async with self.sessions.begin() as db:
            db.add(Bonus(user_id=1, kind="first_test", amount=0, seen=True))
            db.add(Bonus(user_id=2, kind="test:99", amount=70, seen=True))
        async with self.sessions() as db:
            for user_id in (1, 2):
                bonus = await bonuses.available_test_bonus(db, user_id, 1, 4)
                self.assertEqual((bonus["amount"], bonus["answers_per_leaf"]), (1, 3))

    async def test_past_results_and_logs_without_bonus_count_as_a_first_test(self):
        async with self.sessions.begin() as db:
            db.add(Category(id=1, name="Тесты", price=0, description=""))
            db.add(Test(id=1, category_id=1, name="Старый тест"))
            await db.flush()
            db.add(Progress(user_id=1, test_id=1, value=1))
            db.add(ProgressLog(user_id=2, test_id=1))
        async with self.sessions() as db:
            for user_id in (1, 2):
                self.assertIsNone(await bonuses.available_test_bonus(db, user_id, 1, 2))
                self.assertEqual((await bonuses.available_test_bonus(db, user_id, 2, 3))["amount"], 1)

    async def test_bonus_changes_only_apply_to_unearned_rewards(self):
        async with self.sessions.begin() as db:
            db.add(Category(id=1, name="Тесты", price=0, description=""))
            db.add(Test(id=1, category_id=1, name="Тест", questions=[Question(id=1, name="Вопрос")]))
            with patch.dict(BONUSES, diary_answer=50), patch.object(bonuses, "FIRST_TEST_BONUS", 1):
                self.assertEqual(await bonuses.award(1, "diary_answer", session=db), 50)
                self.assertEqual(await bonuses.award_test_bonus(db, 1, 1, 1), 1)

        async with self.sessions.begin() as db:
            earned = {b["kind"]: b["amount"] for b in await bonuses.bonus_list(db, 1) if b["done"]}
            self.assertEqual(earned, {"diary_answer": 50, "test:1": 1})
            self.assertEqual(await bonuses.award(1, "diary_answer", session=db), 0)
            self.assertEqual(await bonuses.award_test_bonus(db, 1, 1, 1), 0)
            self.assertEqual((await db.get(User, 1)).balance, 51)

            available = {b["kind"]: b["amount"] for b in await bonuses.bonus_list(db, 2)}
            expected = dict.fromkeys(bonuses.BONUS_TEXTS, 17)
            expected.update({"friend_invited": 50, "compatibility": 33, "test:1": 17})
            expected.update({"diary_streak:3": 3, "diary_streak:7": 8, "diary_streak:14": 17, "diary_streak:30": 33})
            self.assertEqual(available, expected)

    async def test_all_report_types_share_one_bonus_even_when_created_together(self):
        types = ("repeating_events", "effective_reactions", "energy", "competence")
        url = "https://ai.example"
        response = Response(200, request=Request("POST", url), json={
            "choices": [{"finish_reason": "stop", "message": {"content": "Готовый отчёт"}}],
        })
        with (
            patch.object(AsyncClient, "post", return_value=response),
            patch("backend.database.async_session", self.sessions),
            patch.object(bonuses, "async_session", self.sessions),
            patch.object(reports, "_notify_if_unread", new_callable=AsyncMock),
        ):
            results = await asyncio.gather(*(
                reports._generate_report_bg(1, kind, kind, "Записи", None, None, url, "test", 10, None)
                for kind in types
            ))
        self.assertTrue(all(result["status"] == "success" for result in results))
        async with self.sessions() as db:
            self.assertEqual((await db.get(User, 1)).balance, 17)
            self.assertEqual(list(await db.scalars(select(TokenMovement.amount))), [17])
            tasks = [b for b in await bonuses.bonus_list(db, 1) if b["kind"].startswith("report")]
            self.assertEqual([b["kind"] for b in tasks], ["report"])
            self.assertTrue(tasks[0]["done"] and tasks[0]["new"])
            self.assertEqual(await bonuses.award(1, "report", session=db), 0)

    async def test_old_report_bonuses_count_as_one_completed_step_without_recrediting(self):
        async with self.sessions.begin() as db:
            db.add_all([
                Bonus(user_id=1, kind="report_energy", amount=0, seen=True),
                Bonus(user_id=1, kind="report_competence", amount=50, seen=False),
                Bonus(user_id=1, kind="report_repeating_events", amount=50, seen=True),
                Bonus(user_id=2, kind="report_effective_reactions", amount=0, seen=True),
            ])
            (await db.get(User, 1)).balance = 100

        async with self.sessions() as db:
            for user_id, balance, amount in [(1, 100, 50), (2, 0, 0)]:
                self.assertEqual(await bonuses.award(user_id, "report", session=db), 0)
                self.assertEqual((await db.get(User, user_id)).balance, balance)
                tasks = [b for b in await bonuses.bonus_list(db, user_id) if b["kind"].startswith("report")]
                self.assertEqual([(b["kind"], b["done"], b["amount"]) for b in tasks], [("report", True, amount)])
            await bonuses.mark_seen(db, 1, ["report"])
            self.assertFalse(any(b["new"] for b in await bonuses.bonus_list(db, 1)))
            self.assertEqual(await db.scalar(select(func.count()).select_from(Bonus)), 4)
            self.assertEqual(await db.scalar(select(func.count()).select_from(TokenMovement)), 0)

    async def test_partner_source_visible_before_first_invitation(self):
        async with self.sessions.begin() as db:
            (await db.get(User, 2)).admin = True
            db.add_all([PartnerAccount(user_id=1, enabled=True), PartnerAccount(user_id=2, enabled=True), User(id=3)])
            old = TrackingLink(name="Прежняя", code="old", partner_id=1, archived=True)
            db.add_all([old, TrackingLink(name="Закрытая", code="unused", partner_id=1, archived=True)])
            await db.flush()
            db.add(ReferralAttribution(user_id=3, inviter_id=1, partner_id=1, source_id=old.id, kind="partner"))

        link = (await self.client.post("/api/referral/links", json={"name": "Новая площадка"})).json()
        owner = (await self.client.get("/api/referral")).json()
        self.assertCountEqual([s["id"] for s in owner["sources"]], [old.id, link["id"]])

        self.user_id = 2
        self.assertEqual((await self.client.get("/api/referral")).json()["sources"], [])
        report = (await self.client.get("/api/referral?admin=true")).json()
        self.assertEqual([s["id"] for s in report["sources"]], [old.id, link["id"]])
        self.assertEqual(report["summary"]["members"], 1)
        source = report["sources"][1]
        self.assertEqual(source["name"], link["name"])
        self.assertEqual(source["stats"]["invited"], 0)
        filtered = (await self.client.get(f"/api/referral?admin=true&source_id={link['id']}")).json()
        self.assertEqual(filtered["summary"], source["stats"])
        self.assertEqual(filtered["members"], [])
        branch = (await self.client.get(f"/api/referral?admin=true&branch_id={report['members'][0]['id']}")).json()
        self.assertEqual(branch["sources"], [])

    async def test_partner_links_and_metrics_without_finance_or_commission(self):
        async with self.sessions.begin() as db:
            db.add(PartnerAccount(user_id=1, enabled=True, payouts_enabled=False))
        created = await self.client.post("/api/referral/links", json={"name": "Канал"})
        self.assertEqual(created.status_code, 200)
        self.assertEqual((await self.client.get("/api/referral/links")).json()["partner"], [created.json()])
        async with self.sessions.begin() as db:
            db.add(ReferralAttribution(user_id=2, inviter_id=1, partner_id=1, source_id=created.json()["id"], kind="partner"))
        self.user_id = 2
        await self.client.post("/api/balance/topup", json={"leaves": 50, "amount": 150})
        self.check.return_value = yoo.PaymentInfo("succeeded", Decimal("150.00"), "RUB", None, None)
        self.assertEqual((await self.client.get("/api/subscription/status/order")).json()["status"], "success")
        self.user_id = 1
        report = (await self.client.get("/api/referral?period=all")).json()
        self.assertEqual(report["summary"]["topup_rubles"], 150)
        self.assertEqual(report["summary"]["tokens"]["topup"], 50)
        self.assertIsNone(report["summary"]["commission"])
        self.assertEqual(report["sources"][0]["name"], "Канал")
        member = await self.client.get(f"/api/referral/members/{report['members'][0]['id']}?period=all")
        self.assertIsNone(member.json()["stats"]["commission"])
        for path in ("/api/referral/finance", "/api/referral?admin=true"):
            self.assertEqual((await self.client.get(path)).status_code, 403)
        req = {"request_key": str(uuid4()), "payout_phone": "+70000000000", "payout_bank": "Банк"}
        self.assertEqual((await self.client.post("/api/referral/withdraw", json=req)).status_code, 403)
        async with self.sessions() as db:
            self.assertIsNone(await db.scalar(select(PartnerEarning.id)))
            self.assertIsNone(await db.scalar(select(PartnerWithdrawal.id)))

    async def test_ai_charges_and_refunds_across_price_changes(self):
        async with self.sessions() as db:
            user = await db.get(User, 1)
            for feature, price in billing.AI_PRICES.items():
                with self.subTest(feature=feature):
                    user.balance = price - 1
                    await db.commit()
                    with self.assertRaises(HTTPException) as error:
                        await billing.charge(db, user.id, feature)
                    self.assertEqual(error.exception.status_code, 402)
                    self.assertEqual(user.balance, price - 1)

                    user.balance = price
                    await db.commit()
                    charge_id = await billing.charge(db, user.id, feature)
                    self.assertEqual(user.balance, 0)
                    self.assertEqual((await db.get(TokenMovement, charge_id)).amount, price)
                    with patch.dict(billing.AI_PRICES, {feature: price * 10}):
                        await billing.refund_charge(db, user.id, charge_id)
                        await billing.refund_charge(db, user.id, charge_id)
                    await db.commit()
                    self.assertEqual(user.balance, price)

            user.premium_until = datetime.utcnow() + timedelta(days=1)
            user.balance = 0
            await db.commit()
            for feature in billing.AI_PRICES:
                self.assertIsNone(await billing.charge(db, user.id, feature))
            self.assertEqual(user.balance, 0)

    async def test_leaf_exchange_preserves_rubles_and_converts_outstanding_refunds(self):
        revision = import_module("migrations.versions.0a1b2c3d4e5f_whole_leaves")

        def exchange(conn):
            with Operations.context(MigrationContext.configure(conn)):
                revision.downgrade()
                conn.exec_driver_sql("UPDATE users SET balance = CASE id WHEN 1 THEN 31 ELSE 3000 END")
                conn.exec_driver_sql("""
                    INSERT INTO bonuses (user_id, kind, amount, seen, created_at, updated_at)
                    VALUES (1, 'light_theme', 500, true, now(), now()), (1, 'first_test', 0, true, now(), now())
                """)
                conn.exec_driver_sql("""
                    INSERT INTO token_movements (user_id, kind, feature, amount, created_at, updated_at)
                    VALUES (1, 'spend', 'diary_answer', 470, now(), now())
                """)
                conn.exec_driver_sql("""
                    INSERT INTO payments (user_id, amount, is_topup, success, is_premium_subscription, is_recurring,
                                          created_at, updated_at)
                    VALUES (2, 100, true, false, false, false, now(), now()),
                           (2, 299, false, true, true, false, now(), now())
                """)
                revision.upgrade()

        async with self.sessions.begin() as db:
            await (await db.connection()).run_sync(exchange)
            account = await db.get(User, 1)
            self.assertEqual((account.balance_before_exchange, account.balance, account.test_answer_remainder), (31, 2, 0))
            self.assertEqual((await db.get(User, 2)).balance, 100)
            self.assertCountEqual(await db.scalars(select(Bonus.amount)), [0, 17])
            self.assertEqual(await bonuses.award(1, "light_theme", session=db), 0)
            payment_rows = await db.execute(select(Payment.amount, Payment.topup_leaves, Payment.success))
            self.assertCountEqual(payment_rows.all(), [(100, 34, False), (299, None, True)])
            charge = await db.scalar(select(TokenMovement))
            self.assertEqual((charge.amount_before_exchange, charge.amount), (470, 16))
            await billing.refund_charge(db, 1, charge.id)
            await billing.refund_charge(db, 1, charge.id)
            self.assertEqual(account.balance, 18)

    async def test_free_access_migration_starts_once_for_existing_app_users(self):
        revision = import_module("migrations.versions.5e6f7a8b9c0d_intro_access")
        before = datetime.utcnow()
        premium = before + timedelta(days=4)

        def upgrade(conn):
            with Operations.context(MigrationContext.configure(conn)):
                revision.downgrade()
                revision.upgrade()

        with patch.object(settings, "INTRO_FREE_ACCESS", True):
            async with self.sessions.begin() as db:
                user = await db.get(User, 1)
                user.first_opened_at = before - timedelta(days=60)
                user.has_opened_app = True
                user.premium_until = premium
                db.add(User(id=3, has_opened_app=True, premium_until=datetime(2099, 1, 1)))
                await db.flush()
                await (await db.connection()).run_sync(upgrade)
            async with self.sessions() as db:
                user = await db.get(User, 1)
                self.assertTrue(before <= user.free_access_until - timedelta(days=21) <= datetime.utcnow())
                self.assertEqual(user.premium_until, premium + timedelta(days=21))
                self.assertIsNone((await db.get(User, 2)).free_access_until)
                legacy = await db.get(User, 3)
                self.assertEqual(legacy.free_access_until, user.free_access_until)
                self.assertEqual(legacy.premium_until, datetime(2099, 1, 1))

    async def test_first_open_grants_personal_access_then_restores_charges(self):
        with patch.object(settings, "INTRO_FREE_ACCESS", True):
            async with self.sessions.begin() as db:
                user = await db.get(User, 1)
                user.created_at = datetime.utcnow() - timedelta(days=100)
                user.has_started_bot = True
            results = await asyncio.gather(self.client.get("/api/profile"), self.client.get("/api/profile"))
            first, second = [response.json() for response in results]
            self.assertTrue(first["free_access"] and first["dictation_unlimited"])
            self.assertFalse(first["dictation_trial"] or first["has_active_subscription"])
            self.assertTrue(first["payments_enabled"])
            self.assertEqual(first["prices"], {
                "premium": PREMIUM_PRICE,
                "premium_gifts": [{"days": days, "amount": amount} for days, amount in PREMIUM_GIFT_PRICES.items()],
            })
            self.assertEqual(first["free_access_until"], second["free_access_until"])
            async with self.sessions.begin() as db:
                user = await db.get(User, 1)
                self.assertEqual(user.free_access_until - user.first_opened_at, timedelta(days=21))
                self.assertFalse(billing.has_free_access(user, user.free_access_until))
                self.assertIsNone(user.premium_until)
                self.assertIsNone((await db.get(User, 2)).free_access_until)
                for feature in billing.AI_PRICES:
                    self.assertTrue(billing.can_use(user, feature))
                    self.assertIsNone(await billing.charge(db, 1, feature))
                self.assertEqual(user.balance, 0)
                self.assertIsNone(await db.scalar(select(TokenMovement)))
            topup = await self.client.post("/api/balance/topup", json={"amount": 300, "leaves": 100})
            self.assertEqual(topup.status_code, 409)
            self.create.assert_not_awaited()
            async with self.sessions.begin() as db:
                user = await db.get(User, 1)
                user.free_access_until = datetime.utcnow() - timedelta(seconds=1)
                user.balance = 100
            expired = (await self.client.get("/api/profile")).json()
            self.assertFalse(expired["free_access"] or expired["dictation_unlimited"])
            self.assertTrue(expired["dictation_trial"] and expired["payments_enabled"])
            self.assertEqual(expired["prices"]["diary_answer"], 16)
            async with self.sessions() as db:
                db.info["expect_free"] = True
                with self.assertRaises(HTTPException) as stale:
                    await billing.charge(db, 1, "diary_answer")
                self.assertEqual(stale.exception.status_code, 409)
                self.assertEqual((await db.get(User, 1)).balance, 100)
                db.info.clear()
                self.assertIsNotNone(await billing.charge(db, 1, "diary_answer"))
                self.assertEqual((await db.get(User, 1)).balance, 84)
            self.assertEqual((await self.client.post("/api/subscription/buy", json={})).status_code, 200)

    async def test_free_access_allows_premium_and_gifts_without_losing_free_days(self):
        with patch.multiple(settings, INTRO_FREE_ACCESS=True, YOOKASSA_AUTORENEW=True):
            first = (await self.client.get("/api/profile")).json()
            self.assertTrue(first["free_access"] and first["premium_autorenew"])
            self.assertEqual(first["access_level"], "Free")
            consent = {"terms_version": first["premium_autorenew_terms_version"],
                       "period_days": first["premium_period_days"], "amount": first["prices"]["premium"]}
            order = await self.client.post("/api/subscription/buy", json={"autorenew": consent})
            self.assertEqual(order.status_code, 200)
            self.check.return_value = yoo.PaymentInfo("succeeded", Decimal(PREMIUM_PRICE), "RUB", "saved", None)
            for _ in range(2):
                self.assertEqual((await self.client.get("/api/subscription/status/order")).json(), {"status": "success"})
            paid = (await self.client.get("/api/profile")).json()
            self.assertEqual(paid["free_access_until"], first["free_access_until"])
            self.assertTrue(paid["has_active_subscription"] and paid["dictation_unlimited"])
            self.assertEqual(paid["autorenew_amount"], PREMIUM_PRICE)
            self.assertEqual(paid["autorenew_not_before"], paid["access_expires_at"])
            self.assertEqual((await self.client.post("/api/subscription/buy", json={})).status_code, 409)
            self.create.return_value.id = "gift-order"
            gift = await self.client.post("/api/gifts/buy?method=sbp", json={"days": 90, "amount": 600})
            self.assertEqual(gift.status_code, 200)
            self.assertFalse(self.create.await_args.args[0]["save_payment_method"])
            self.check.return_value = yoo.PaymentInfo("succeeded", Decimal(600), "RUB", None, None)
            self.assertEqual((await self.client.get("/api/subscription/status/gift-order")).json(), {"status": "success"})
            item, = (await self.client.get("/api/gifts")).json()["gifts"]
            self.user_id = 2
            await self.client.get("/api/profile")
            self.app.dependency_overrides.pop(payments.validate_twa_data)
            headers = self.gift_headers(2, self.gift_payload(item["link"]))
            self.assertEqual((await self.client.post("/api/gifts/claim", headers=headers)).status_code, 200)
            async with self.sessions() as db:
                buyer, recipient = await db.get(User, 1), await db.get(User, 2)
                self.assertEqual(buyer.premium_until, buyer.free_access_until + timedelta(days=PREMIUM_PERIOD_DAYS))
                self.assertEqual(recipient.premium_until, recipient.free_access_until + timedelta(days=90))
                self.assertIsNone(recipient.yookassa_payment_method_id)

    async def test_history_survives_diary_save_and_is_private_and_paginated(self):
        from backend.api.main import app as production
        from backend.api.routers import chat_history, diary_modes

        self.enterContext(patch.object(chat_history, "async_session", self.sessions))
        self.enterContext(patch.object(diary_modes, "async_session", self.sessions))
        self.enterContext(patch.object(chat_history, "PAGE_SIZE", 1))
        reserve = self.enterContext(patch.object(diary_modes, "reserve"))
        generate = self.enterContext(patch.object(diary_modes, "generate", return_value={
            "summary": "День у моря.", "reply": "Что запомнилось?",
        }))
        app = FastAPI()
        app.dependency_overrides[diary_modes.validate_twa_data] = lambda: {"id": self.user_id}
        # Важен и порядок маршрутов относительно /api/diary/{entry_id}.
        app.include_router(production.router)
        client = AsyncClient(transport=ASGITransport(app=app), base_url="https://app.example.org",
                             headers={"origin": "https://app.example.org", "x-abc-csrf": "1"})
        self.addAsyncCleanup(client.aclose)
        url = "/api/diary/conversation"
        data = {"words": "Я у моря.", "mode": "chat", "day": "2026-12-30", "message_id": str(uuid4())}
        first = (await client.post(url, json=data)).json()["turn"]
        self.assertEqual((await client.post(url, json=data)).json()["turn"], first)
        reserve.assert_awaited_once()
        generate.assert_awaited_once()
        self.assertEqual((await client.post(url, json={**data, "words": "Другое"})).status_code, 409)
        async with self.sessions.begin() as db:
            db.add(DiaryEntry(user_id=1, date=datetime(2026, 12, 30).date(), event="Моя запись", reaction=""))
        self.user_id = 2
        self.assertEqual((await client.get(url)).json()["turns"], [])
        other = (await client.post(url, json={**data, "words": "Привет"})).json()["turn"]
        self.user_id = 1
        second = (await client.post(url, json={**data, "day": "2026-12-31", "message_id": str(uuid4()),
                                               "words": "Солнце"})).json()["turn"]
        self.assertNotIn("memory", generate.await_args_list[1].args[1])
        self.assertEqual(generate.await_args.args[1]["memory"]["entries"][0]["text"], "Моя запись")
        page = await client.get(url)
        self.assertIn("no-store", page.headers["cache-control"])
        self.assertEqual(page.json(), {"turns": [second], "more": True})
        self.assertNotIn("summary", second)
        self.assertEqual((await client.get(url, params={"before": second["id"]})).json(),
                         {"turns": [first], "more": False})
        # В тот же день начинаем ещё одну запись. Ни чужой ID, ни старая
        # запись, ни прежние реплики не должны стать частью нового диалога.
        async def send(words, ids):
            response = await client.post(url, json={**data, "words": words, "entry_turn_ids": ids,
                                                    "message_id": str(uuid4()), "defer_entry": True})
            self.assertEqual(response.status_code, 200)
            return response.json()["turn"], generate.await_args.args[1]

        new, payload = await send("Меня взяли в театр!", [])
        self.assertNotIn("memory", payload)
        self.assertEqual(payload["history"], [])
        followup, payload = await send("Ура!", [new["id"], other["id"]])
        self.assertEqual([t["words"] for t in payload["history"]], [new["words"]])
        self.assertNotIn("memory", payload)
        _, payload = await send("Помнишь, что я писал про море?", [new["id"], followup["id"]])
        self.assertEqual([t["words"] for t in payload["history"]], [new["words"], followup["words"]])
        self.assertEqual([t["words"] for t in payload["memory"]["past"]], [first["words"], second["words"]])
        self.assertEqual(payload["memory"]["entries"][0]["text"], "Моя запись")
        # Новый диалог видит текущую запись и сохраняет ответ в общей истории.
        topic = {**data, "words": "Хочу спокойно поговорить об этом.", "topic": "stress", "style": "listen",
                 "entry_turn_ids": [new["id"], other["id"]], "message_id": str(uuid4()), "defer_entry": True}
        self.assertEqual((await client.post(url + "/topic", json=topic, headers={"x-abc-csrf": ""})).status_code, 403)
        response = await client.post(url + "/topic", json=topic)
        self.assertEqual(response.status_code, 200)
        self.assertEqual([t["words"] for t in generate.await_args.args[1]["history"]], [new["words"]])
        self.assertIn("instructions", generate.await_args.kwargs)
        self.assertEqual((await client.get(url)).json()["turns"], [response.json()["turn"]])
        self.assertEqual((await client.delete(url, headers={"x-abc-csrf": ""})).status_code, 403)
        self.assertEqual((await client.delete(url)).status_code, 200)
        self.assertEqual((await client.get(url)).json()["turns"], [])
        async with self.sessions() as db:
            self.assertEqual((await db.scalar(select(DiaryEntry))).event, "Моя запись")
        self.user_id = 2
        self.assertEqual((await client.get(url)).json()["turns"], [other])

    async def test_conversation_memory_uses_own_recent_entries_and_latest_tests(self):
        from backend.api.routers import diary_modes

        day = datetime(2026, 12, 30).date()
        async with self.sessions.begin() as db:
            db.add(Category(id=1, name="Общение", price=0, description=""))
            await db.flush()
            db.add_all([Test(id=i, category_id=1, name=f"Тест {i}") for i in range(1, 13)])
            await db.flush()
            db.add_all([Progress(user_id=1, test_id=i, hardcode_value=f"Итог теста {i}") for i in range(1, 12)])
            await db.flush()
            db.add(Progress(user_id=1, test_id=1, hardcode_value=(
                "Магнетический лидер (Высокая уверенность + Высокая открытость): старое описание"
            )))
            for user, days, text in [(1, 0, "Сегодня в лесу"), (1, 6, "Наша прогулка"), (1, 7, "Старая запись"),
                                     (1, -1, "Следующий день"), (2, 0, "Другая запись")]:
                db.add(DiaryEntry(user_id=user, date=day - timedelta(days=days), event=text, reaction=""))
        with patch.object(diary_modes, "async_session", self.sessions):
            context = await diary_modes.memory(1, day)
            self.assertEqual([e["text"] for e in context["entries"]], [
                "Сегодня в лесу", "Наша прогулка", "Старая запись",
            ])
            self.assertEqual(len(context["tests"]), 11)
            reading = context["tests"][0]
            self.assertEqual(reading["name"], "Тест 1")
            self.assertIn("Высокая уверенность и высокая открытость", reading["text"])
            self.assertIn("легко начать разговор", reading["text"])
            self.assertNotIn("Магнетический лидер", reading["text"])
            self.assertNotIn("Что попробовать", reading["text"])
            self.assertEqual(context["tests"][-1]["text"], "Итог теста 11")
            other = await diary_modes.memory(2, day)
            self.assertEqual(other["tests"], [])
            self.assertEqual([e["text"] for e in other["entries"]], ["Другая запись"])

    async def test_free_access_dictation_ignores_used_trial_and_restores_it_after_expiry(self):
        from backend import dictation

        with (
            patch.object(settings, "INTRO_FREE_ACCESS", True),
            patch("backend.database.async_session", self.sessions),
            patch("httpx.AsyncClient") as provider,
            patch.object(dictation, "check_limits", new_callable=AsyncMock) as limits,
            patch.object(dictation, "record", new_callable=AsyncMock) as log,
            patch.object(dictation, "trial_used", new_callable=AsyncMock, return_value=True) as used,
        ):
            provider.return_value.__aenter__.return_value.post.return_value = Response(200, json={"text": "Привет"})
            async with self.sessions.begin() as db:
                (await db.get(User, 1)).free_access_until = datetime.utcnow() + timedelta(days=1)
            for _ in range(2):
                response = await self.client.post("/api/diary/transcribe", content=b"audio")
                self.assertEqual(response.json(), {"text": "Привет", "trial_used": False})
            self.assertEqual(log.await_count, 2)
            self.assertFalse(log.await_args.args[2])
            self.assertFalse(log.await_args.kwargs["metered"])
            used.assert_not_awaited()
            limits.assert_not_awaited()
            async with self.sessions.begin() as db:
                (await db.get(User, 1)).free_access_until = datetime.utcnow()
            response = await self.client.post("/api/diary/transcribe", content=b"audio")
            self.assertEqual(response.status_code, 403)

    async def test_free_access_preserves_gifts_and_stops_renewal_attempts(self):
        with patch.object(settings, "INTRO_FREE_ACCESS", True):
            async with self.sessions() as db:
                user = await db.get(User, 1)
                now = datetime.utcnow()
                user.free_access_until = now + timedelta(days=21)
                user.premium_until = now
                user.yookassa_payment_method_id = "method"
                user.autorenew_consent_payment_id = 1
                await db.commit()
                self.assertIsNone(await subscriptions._prepare_renewal(db, user.id, now))
                self.notify.assert_not_awaited()
                billing.add_premium_days(user, 30, now)
                self.assertEqual(user.premium_until, now + timedelta(days=51))
                billing.add_premium_days(user, 30, now)
                self.assertEqual(user.premium_until, now + timedelta(days=81))

    async def test_profile_prices_and_first_diary_answer(self):
        account = (await self.client.get("/api/profile")).json()
        self.assertEqual(account["prices"], {
            "premium": 299, "rubles_per_leaf": 3, "min_topup_leaves": 34, "max_topup_leaves": 16666,
            "premium_gifts": [
                {"days": 30, "amount": 299}, {"days": 90, "amount": 600},
                {"days": 180, "amount": 1000}, {"days": 360, "amount": 1800},
            ],
            "diary_answer": 16, "report": 61, "portrait": 96, "compatibility": 88,
        })
        self.assertEqual(account["premium_period_days"], 30)
        async with self.sessions() as db:
            self.assertEqual(await bonuses.award_test_bonus(db, 1, 1, 20), 17)
            charge_id = await billing.charge(db, 1, "diary_answer")
            self.assertIsNotNone(charge_id)
            self.assertEqual((await db.get(User, 1)).balance, 1)
            self.assertEqual(await bonuses.award(1, "diary_answer", session=db), 17)
            self.assertEqual((await db.get(User, 1)).balance, 18)

    async def test_legacy_and_fixed_topups_settle_at_order_quantity(self):
        async with self.sessions.begin() as db:
            db.add_all([
                Payment(user_id=1, uuid="old", is_topup=True, amount=None),
                Payment(user_id=1, uuid="fixed", is_topup=True, amount=300, topup_leaves=100),
            ])
        for order, rubles, leaves in [("old", 100, 34), ("fixed", 300, 100)]:
            self.check.return_value = yoo.PaymentInfo("succeeded", Decimal(rubles), "RUB", None, None)
            with patch.object(billing, "RUBLES_PER_LEAF", 5 if order == "fixed" else 3):
                for _ in range(2):
                    result = await self.client.get(f"/api/subscription/status/{order}")
                    self.assertEqual(result.json(), {"status": "success"})
            self.assertIn(f"{leaves} листик", self.notify.await_args.args[1])
        async with self.sessions() as db:
            self.assertEqual((await db.get(User, 1)).balance, 134)
            self.assertCountEqual(await db.scalars(select(TokenMovement.amount)), [34, 100])
            self.assertCountEqual(await db.scalars(select(Payment.topup_leaves)), [34, 100])

    async def test_topup_validation_status_and_concurrent_webhooks(self):
        async with self.sessions.begin() as db:
            db.add(PartnerAccount(user_id=2, enabled=True))
            db.add(ReferralAttribution(user_id=1, inviter_id=2, partner_id=2, kind="partner"))
        for count in (0, 33, 16667):
            invalid = await self.client.post("/api/balance/topup", json={"leaves": count, "amount": count * 3})
            self.assertEqual(invalid.status_code, 400)
        for payload in ({"amount": 300}, {"leaves": 100, "amount": 299}):
            self.assertEqual((await self.client.post("/api/balance/topup", json=payload)).status_code, 409)
        for count in (True, 50.5, "100"):
            invalid = await self.client.post("/api/balance/topup", json={"leaves": count, "amount": 300})
            self.assertEqual(invalid.status_code, 422)
        self.create.assert_not_awaited()
        order = await self.client.post("/api/balance/topup?method=sbp", json={"leaves": 100, "amount": 300},
                                       headers={"Origin": "https://app.example.org"})
        self.assertEqual(order.json()["payment_id"], "order")
        payload = self.create.await_args.args[0]
        self.assertEqual(payload["payment_method_data"], {"type": "sbp"})
        self.assertEqual(payload["confirmation"]["return_url"], "https://app.example.org/?page=billing")
        self.assertEqual(payload["amount"], {"value": "300.00", "currency": "RUB"})
        self.assertIn("100 листиков", payload["description"])
        status = "/api/subscription/status/order"
        self.user_id = 2
        self.assertEqual((await self.client.get(status)).status_code, 404)
        self.user_id = 1
        hook = {"event": "payment.succeeded", "object": {"id": "order"}}
        info = yoo.PaymentInfo("pending", Decimal(300), "RUB", None, None)
        self.check.return_value = info
        for state in ("pending", "canceled"):
            info.status = state
            self.assertEqual((await self.client.get(status)).json()["status"], state)
            await self.client.post("/api/webhook/yookassa", json=hook)
        info.status = "succeeded"
        for amount, currency in [(301, "RUB"), (300, "USD")]:
            info.amount, info.currency = Decimal(amount), currency
            self.assertEqual((await self.client.get(status)).status_code, 502)
        async with self.sessions() as db:
            self.assertEqual((await db.get(User, 1)).balance, 0)
        info.currency = "RUB"
        responses = await asyncio.gather(self.client.get(status), *(self.client.post("/api/webhook/yookassa", json=hook) for _ in range(5)))
        self.assertTrue(all(r.status_code == 200 for r in responses))
        self.assertEqual((await self.client.get(status)).json(), {"status": "success"})
        self.notify.assert_awaited_once()
        async with self.sessions() as db:
            self.assertEqual(await db.scalar(select(Payment.topup_leaves)), 100)
            self.assertEqual((await db.get(User, 1)).balance, 100)
            self.assertEqual((await db.scalars(select(TokenMovement.amount))).all(), [100])
            self.assertEqual((await db.scalars(select(PartnerEarning.amount_kopecks))).all(), [15000])

    async def test_gift_checkout_prices(self):
        url = "/api/gifts/buy"
        self.assertEqual((await self.client.post(url, json={"days": 30, "amount": 250})).status_code, 409)
        self.create.assert_not_awaited()
        for days, amount in [(30, PREMIUM_PRICE), (90, 600), (180, 1000), (360, 1800)]:
            self.create.return_value.id = f"order-{days}"
            response = await self.client.post(url, json={"days": days, "amount": amount})
            self.assertEqual(response.status_code, 200)
            self.assertEqual(self.create.await_args.args[0]["amount"], {"value": f"{amount}.00", "currency": "RUB"})

    async def test_existing_gift_checkout_keeps_original_price(self):
        async with self.sessions.begin() as db:
            db.add(Payment(user_id=1, uuid="previous", is_premium_gift=True, premium_period_days=90, amount=897))
        self.check.return_value = yoo.PaymentInfo("succeeded", Decimal(897), "RUB", None, None)
        result = await self.client.get("/api/subscription/status/previous")
        self.assertEqual(result.json(), {"status": "success"})
        gifts = (await self.client.get("/api/gifts")).json()["gifts"]
        self.assertEqual([gift["days"] for gift in gifts], [90])

    async def test_gift_requires_confirmed_order_and_leaves_buyers_subscription_alone(self):
        until = datetime.utcnow() + timedelta(days=10)
        async with self.sessions.begin() as db:
            buyer = await db.get(User, 1)
            buyer.premium_until = until
            buyer.yookassa_payment_method_id = "original"
            buyer.autorenew_consent_payment_id = 42
        settings.YOOKASSA_AUTORENEW = True
        offers = (await self.client.get("/api/profile")).json()["prices"]["premium_gifts"]
        self.assertEqual({o["days"]: o["amount"] for o in offers}, PREMIUM_GIFT_PRICES)
        url = "/api/gifts/buy"
        for bad in ({"days": 0, "amount": 0}, {"days": 90, "amount": 299}, {"days": True, "amount": 299},
                    {"days": 90, "amount": 897}, {"days": 30, "amount": 299, "autorenew": True}):
            self.assertIn((await self.client.post(url, json=bad)).status_code, (409, 422))
        self.create.assert_not_awaited()
        order = await self.client.post(url + "?method=sbp", json={"days": 90, "amount": 600},
                                       headers={"Origin": "https://app.example.org"})
        self.assertEqual(order.json()["payment_id"], "order")
        payload = self.create.await_args.args[0]
        self.assertEqual(payload["confirmation"]["return_url"], "https://app.example.org/?page=gifts")
        self.assertEqual(payload["amount"], {"value": "600.00", "currency": "RUB"})
        self.assertEqual(payload["payment_method_data"], {"type": "sbp"})
        self.assertFalse(payload["save_payment_method"])
        status = "/api/subscription/status/order"
        self.check.return_value = yoo.PaymentInfo("succeeded", Decimal(299), "RUB", "ignored", None)
        self.assertEqual((await self.client.get(status)).status_code, 502)
        self.assertEqual((await self.client.get("/api/gifts")).json()["gifts"], [])
        self.check.return_value.amount = Decimal(600)
        self.check.return_value.captured_at = datetime(2026, 12, 28, 12, 35)
        hook = {"event": "payment.succeeded", "object": {"id": "order"}}
        responses = await asyncio.gather(self.client.get(status), *(self.client.post("/api/webhook/yookassa", json=hook) for _ in range(4)))
        self.assertTrue(all(r.status_code == 200 for r in responses))
        self.notify.assert_awaited_once()
        items = (await self.client.get("/api/gifts")).json()["gifts"]
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]["days"], 90)
        self.assertEqual(items[0]["created_at"], "2026-12-28T12:35:00Z")
        self.assertRegex(items[0]["link"], r"^https://example\.org/gift/[A-Z2-7]{5}(-[A-Z2-7]{5}){3}$")
        self.user_id = 2
        self.assertEqual((await self.client.get("/api/gifts")).json()["gifts"], [])
        async with self.sessions() as db:
            buyer = await db.get(User, 1)
            self.assertEqual(buyer.premium_until, until)
            self.assertFalse(buyer.has_career_access)
            self.assertEqual(buyer.yookassa_payment_method_id, "original")
            self.assertEqual(buyer.autorenew_consent_payment_id, 42)

    @staticmethod
    def gift_payload(link):
        return "gift_" + link.rsplit("/", 1)[1]

    @staticmethod
    def gift_headers(user_id, payload):
        data = {"auth_date": str(int(time.time())), "start_param": payload,
                "user": json.dumps({"id": user_id, "first_name": "Test"})}
        key = hmac.digest(b"WebAppData", settings.BOT_TOKEN.encode(), "sha256")
        message = "\n".join(f"{k}={v}" for k, v in sorted(data.items()))
        data["hash"] = hmac.digest(key, message.encode(), "sha256").hex()
        return {"Authorization": "Bearer " + urlencode(data)}

    async def gift_event(self, user_id, **message):
        from aiogram.utils.i18n import I18n
        from backend.telegram.bot import bot, dp
        from paths import LOCALES

        sender = {"id": user_id, "first_name": "Саша", "is_bot": False}
        chat = {"type": "private", "id": user_id}
        msg = {"message_id": 1, "date": 1797500000, "from": sender, "chat": chat}
        if "data" in message:
            event = {"callback_query": {"id": "click", "from": sender, "chat_instance": "chat",
                                        "message": msg, **message}}
        else:
            event = {"message": msg | message}
        update = Update.model_validate({"update_id": 1, **event}, context={"bot": bot})
        with I18n(path=LOCALES).context(), patch.object(bot, "session", new_callable=AsyncMock) as telegram:
            import_module("backend.telegram.handlers")
            async with self.sessions() as db:
                data = {"dao": DataAccessObject(db), "bot": bot, "state": AsyncMock(),
                        "event_from_user": update.event.from_user, "event_chat": update.event.message.chat
                        if update.callback_query else update.message.chat}

                async def dispatch(event, data):
                    await dp.observers[event.event_type].trigger(event.event, **data)

                await UserMiddleware()(dispatch, update, data)
        return telegram.await_args.args[1]

    async def test_admin_gift_bot_start_and_forwarded_certificate_share_one_claim(self):
        async with self.sessions.begin() as db:
            (await db.get(User, 1)).admin = True
            db.add(User(id=3))
        req = {"grant_id": str(uuid4()), "style": "moon", "days": 360,
               "recipient": {"username_or_id": "2", "expected_id": "2"}}
        link = (await self.client.post("/api/admin/gifts", json=req)).json()["link"]
        payload = self.gift_payload(link)
        self.assertNotIn("admin", link)
        for method in ("HEAD", "GET"):
            redirect = await self.client.request(method, link)
            self.assertEqual(redirect.status_code, 302)
            self.assertEqual(redirect.headers["location"], settings.BOT_LINK.rstrip("/") + "?start=" + payload)
            self.assertIn("no-store", redirect.headers["cache-control"])
        self.assertEqual((await self.client.get("/gift/invalid")).status_code, 404)
        async with self.sessions() as db:
            legacy = "gift_admin_" + await db.scalar(select(AdminGift.code))
        old = settings.BOT_LINK.rstrip("/") + "?startapp=" + legacy
        other = await self.gift_event(3, text=old)
        self.assertIn("другому получателю", other.text)
        self.assertIsNone(other.reply_markup)
        opened = await self.gift_event(2, text="/start " + payload)
        self.assertIn("360 дней", opened.text)
        button = opened.reply_markup.inline_keyboard[0][0]
        self.assertEqual(button.text, "Принять подарок")
        self.assertLessEqual(len(button.callback_data.encode()), 64)
        forwarded = await self.gift_event(2, caption="Тебе подарок!\n" + old)
        self.assertEqual(forwarded.reply_markup.inline_keyboard[0][0].text, button.text)
        rich = await self.gift_event(2, caption="Открыть подарок", caption_entities=[
            {"type": "text_link", "url": redirect.headers["location"], "offset": 0, "length": 15}])
        self.assertEqual(rich.reply_markup, opened.reply_markup)
        async with self.sessions() as db:
            self.assertIsNone((await db.get(User, 2)).premium_until)
        self.assertIn("другому получателю", (await self.gift_event(3, data=button.callback_data)).text)
        with patch.object(settings, "INTRO_FREE_ACCESS", True):
            for _ in range(2):
                result = await self.gift_event(2, data=button.callback_data)
                self.assertIn("Подарок принят", result.text)
                self.assertEqual(result.reply_markup.inline_keyboard[0][0].web_app.url, settings.telegram_web_app_url)
        self.app.dependency_overrides.pop(payments.validate_twa_data)
        retry = await self.client.post("/api/gifts/claim", headers=self.gift_headers(2, legacy))
        self.assertEqual(retry.json(), {"days": 360, "claimed": True})
        async with self.sessions() as db:
            recipient = await db.get(User, 2)
            self.assertEqual(recipient.premium_until, recipient.free_access_until + timedelta(days=360))
            self.assertIsNone((await db.get(User, 3)).premium_until)

    async def test_paid_gift_bot_accepts_pasted_legacy_link_and_blocks_sender(self):
        async with self.sessions.begin() as db:
            order = Payment(user_id=1, success=True, is_premium_gift=True, premium_period_days=90)
            db.add(order)
            await db.flush()
            db.add(PremiumGift(payment_id=order.id))
        link = (await self.client.get("/api/gifts")).json()["gifts"][0]["link"]
        self.assertIn("твой подарок", (await self.gift_event(1, text=link)).text)
        async with self.sessions() as db:
            code = await db.scalar(select(PremiumGift.code))
        old = settings.BOT_LINK.rstrip("/") + "?startapp=gift_" + code
        preview = await self.gift_event(2, text=old)
        action = preview.reply_markup.inline_keyboard[0][0].callback_data
        self.assertIn("90 дней", (await self.gift_event(2, data=action)).text)
        self.assertIn("уже", (await self.gift_event(2, text=link)).text)
        self.assertIsNone((await self.client.get("/api/gifts")).json()["gifts"][0]["link"])

    async def test_ambiguous_gift_numbers_cannot_claim_either_gift(self):
        async with self.sessions.begin() as db:
            for suffix in ("a", "b"):
                order = Payment(user_id=1, success=True, is_premium_gift=True, premium_period_days=30)
                db.add(order)
                await db.flush()
                db.add(PremiumGift(payment_id=order.id, code="_-" * 8 + suffix * 16))
        first, second = (await self.client.get("/api/gifts")).json()["gifts"]
        self.assertEqual(first["link"], second["link"])
        response = await self.gift_event(2, text=first["link"])
        self.assertIn("недействительна", response.text)
        self.assertIsNone(response.reply_markup)

    async def test_admin_gifts_are_private_free_and_idempotent(self):
        path = "/api/admin/gifts"
        req = {"grant_id": str(uuid4()), "days": 90, "style": "pine", "from_name": "Азбука Я", "to_name": "Саша"}
        self.assertEqual((await self.client.post(path, json=req)).status_code, 403)
        self.assertEqual((await self.client.get(path)).status_code, 403)
        async with self.sessions.begin() as db:
            (await db.get(User, 1)).admin = True
            (await db.get(User, 2)).admin = True
        for invalid in ({"days": 7}, {"style": "none"}, {"to_name": "a" * 21}):
            self.assertEqual((await self.client.post(path, json=req | invalid)).status_code, 422)
        results = await asyncio.gather(*(self.client.post(path, json=req) for _ in range(2)))
        self.assertTrue(all(r.status_code == 200 for r in results))
        gift = results[0].json()
        self.assertEqual(gift, results[1].json())
        self.assertEqual(gift["style"], "pine")
        self.assertEqual(gift["to_name"], "Саша")
        self.assertEqual((await self.client.post(path, json=req | {"days": 30})).status_code, 409)
        self.assertEqual((await self.client.get(path)).json()["gifts"], [gift])
        self.assertEqual((await self.client.get("/api/gifts")).json()["gifts"], [])
        self.create.assert_not_called()
        async with self.sessions() as db:
            self.assertEqual(await db.scalar(select(func.count()).select_from(Payment)), 0)
        self.user_id = 2
        self.assertEqual((await self.client.get(path)).json()["gifts"], [])
        self.assertEqual((await self.client.post(path, json=req)).status_code, 409)
        url = f"{path}/{gift['id']}/telegram"
        self.assertEqual((await self.client.post(url)).status_code, 404)
        self.app.dependency_overrides.pop(payments.validate_twa_data)
        payload = self.gift_payload(gift["link"])
        claim = "/api/gifts/claim"
        self.assertEqual((await self.client.post(claim, headers=self.gift_headers(1, payload))).status_code, 409)
        replies = await asyncio.gather(*(self.client.post(claim, headers=self.gift_headers(i, payload)) for i in (3, 4)))
        self.assertCountEqual([r.status_code for r in replies], [200, 409])
        history = (await self.client.get(path, headers=self.gift_headers(1, payload))).json()["gifts"][0]
        self.assertIsNone(history["link"])
        self.assertIsNotNone(history["claimed_at"])

    async def test_admin_certificate_download_requires_issuer_and_leaves_gift_unsent(self):
        async with self.sessions.begin() as db:
            (await db.get(User, 1)).admin = True
        path = "/api/admin/gifts"
        req = {"grant_id": str(uuid4()), "style": "pine", "days": 180}
        gift = (await self.client.post(path, json=req)).json()
        url = f"{path}/{gift['id']}/download"

        async def prepare():
            return await self.client.post(url, content=b"\xff\xd8\xffimage\xff\xd9", headers={"Content-Type": "image/jpeg"})

        with patch.object(gifts.async_redis, "set", AsyncMock(return_value=True)) as save:
            self.user_id = 2
            self.assertEqual((await prepare()).status_code, 403)
            async with self.sessions.begin() as db:
                (await db.get(User, 2)).admin = True
            self.assertEqual((await prepare()).status_code, 404)
            save.assert_not_awaited()
            self.user_id = 1
            self.assertEqual((await prepare()).status_code, 200)
            self.assertEqual((await self.client.get(path)).json()["gifts"], [gift])
            async with self.sessions.begin() as db:
                (await db.get(AdminGift, gift["id"])).claimed_by = 2
            self.assertEqual((await prepare()).status_code, 409)

    async def test_admin_delivery_targets_confirmed_account_and_keeps_one_code_after_failure(self):
        from aiogram.exceptions import TelegramForbiddenError
        from backend.telegram.bot import bot

        path = "/api/admin/gifts"
        until = datetime.utcnow() + timedelta(days=8)
        async with self.sessions.begin() as db:
            (await db.get(User, 1)).admin = True
            target = await db.get(User, 2)
            target.username = "Recipient"
            target.premium_until = until
        req = {"grant_id": str(uuid4()), "style": "moon", "days": 360,
               "recipient": {"username_or_id": "@recipient", "expected_id": "2"}}
        bad = req | {"recipient": {"username_or_id": "@recipient", "expected_id": "3"}}
        self.assertEqual((await self.client.post(path, json=bad)).status_code, 409)
        gift = (await self.client.post(path, json=req)).json()
        self.assertEqual(gift["recipient_id"], "2")
        async with self.sessions.begin() as db:
            (await db.get(User, 2)).username = "Renamed"
            db.add(User(id=3, username="Recipient"))
        url = f"{path}/{gift['id']}/telegram?prepare=true"

        async def send():
            return await self.client.post(url, content=b"\xff\xd8\xffimage\xff\xd9", headers={"Content-Type": "image/jpeg"})

        with (patch.object(gifts.async_redis, "set", AsyncMock(return_value=True)),
              patch.object(bot, "send_photo", AsyncMock()) as photo,
              patch.object(bot, "save_prepared_inline_message", AsyncMock()) as prepare):
            photo.side_effect = TelegramForbiddenError(method=None, message="Blocked")
            self.assertEqual((await send()).status_code, 403)
            self.assertEqual((await self.client.get(path)).json()["gifts"], [gift])
            photo.reset_mock(side_effect=True)
            replies = await asyncio.gather(send(), send())
            self.assertIn(200, [r.status_code for r in replies])
            self.assertTrue((await send()).json()["sent_at"])
            photo.assert_awaited_once()
            prepare.assert_not_awaited()
            sent = photo.await_args.kwargs
            self.assertEqual(sent["chat_id"], 2)
            button_link = sent["reply_markup"].inline_keyboard[0][0].url
            self.assertIn(f'<a href="{button_link}">Открыть подарок</a>', sent["caption"])
            self.assertEqual(button_link, (await self.client.get(gift["link"])).headers["location"])
            self.assertIn("360 дней", sent["caption"])
        async with self.sessions() as db:
            self.assertEqual((await db.get(User, 2)).premium_until, until)
        self.app.dependency_overrides.pop(payments.validate_twa_data)
        payload = self.gift_payload(gift["link"])
        wrong = self.gift_headers(3, payload)
        self.assertEqual((await self.client.get("/api/gifts/preview", headers=wrong)).status_code, 403)
        self.assertEqual((await self.client.post("/api/gifts/claim", headers=wrong)).status_code, 403)
        headers = self.gift_headers(2, payload)
        for _ in range(2):
            result = await self.client.post("/api/gifts/claim", headers=headers)
            self.assertEqual(result.json(), {"days": 360, "claimed": True})
        self.assertEqual((await self.client.post(url, headers=self.gift_headers(1, payload))).status_code, 409)
        async with self.sessions() as db:
            self.assertEqual((await db.get(User, 2)).premium_until, until + timedelta(days=360))
            self.assertIsNone((await db.get(User, 3)).premium_until)

    async def test_gift_link_for_first_telegram_opening_can_only_be_accepted_once(self):
        await self.client.post("/api/gifts/buy", json={"days": 30, "amount": 299},
                               headers={"Authorization": "Bearer telegram"})
        self.assertEqual(self.create.await_args.args[0]["confirmation"]["return_url"],
                         settings.BOT_LINK.rstrip("/") + "?startapp=gifts")
        self.check.return_value = yoo.PaymentInfo("succeeded", Decimal(299), "RUB", None, None)
        await self.client.get("/api/subscription/status/order")
        payload = self.gift_payload((await self.client.get("/api/gifts")).json()["gifts"][0]["link"])
        self.app.dependency_overrides.pop(payments.validate_twa_data)
        sender = self.gift_headers(1, payload)
        claim = "/api/gifts/claim"
        self.assertEqual((await self.client.post(claim, headers=sender)).status_code, 409)
        self.assertEqual((await self.client.post(claim, headers=self.gift_headers(2, "gift_invalid"))).status_code, 404)
        candidates = [self.gift_headers(i, payload) for i in (3, 4)]
        for headers in candidates:
            preview = await self.client.get("/api/gifts/preview", headers=headers)
            self.assertEqual(preview.json(), {"days": 30, "claimed": False})
        async with self.sessions() as db:
            self.assertIsNone((await db.get(User, 3)).premium_until)
            self.assertFalse((await db.get(User, 3)).has_started_bot)
        start = datetime.utcnow()
        responses = await asyncio.gather(*(self.client.post(claim, headers=h) for h in candidates))
        self.assertCountEqual([r.status_code for r in responses], [200, 409])
        winner = 3 if responses[0].status_code == 200 else 4
        retry = await self.client.post(claim, headers=self.gift_headers(winner, payload))
        self.assertTrue(retry.json()["claimed"])
        gift = (await self.client.get("/api/gifts", headers=sender)).json()["gifts"][0]
        self.assertIsNone(gift["link"])
        self.assertIsNotNone(gift["claimed_at"])
        async with self.sessions() as db:
            user = await db.get(User, winner)
            self.assertTrue(start <= user.premium_until - timedelta(days=30) <= datetime.utcnow())
            self.assertIsNone(user.yookassa_payment_method_id)
            self.assertIsNone((await db.get(User, 7 - winner)).premium_until)
            self.assertIsNone((await db.get(User, 1)).premium_until)

    async def test_concurrent_gifts_extend_existing_access_without_changing_autorenewal(self):
        until = datetime.utcnow() + timedelta(days=5)
        async with self.sessions.begin() as db:
            user = await db.get(User, 2)
            user.premium_until = until
            user.yookassa_payment_method_id = "recipient"
            for days in (180, 360):
                payment = Payment(user_id=1, success=True, is_premium_gift=True, premium_period_days=days)
                db.add(payment)
                await db.flush()
                db.add(PremiumGift(payment_id=payment.id))
        items = (await self.client.get("/api/gifts")).json()["gifts"]
        self.app.dependency_overrides.pop(payments.validate_twa_data)
        headers = [self.gift_headers(2, self.gift_payload(g["link"])) for g in items]
        responses = await asyncio.gather(*(self.client.post("/api/gifts/claim", headers=h) for h in headers * 2))
        self.assertTrue(all(r.status_code == 200 for r in responses))
        async with self.sessions() as db:
            user = await db.get(User, 2)
            self.assertEqual(user.premium_until, until + timedelta(days=540))
            self.assertEqual(user.yookassa_payment_method_id, "recipient")

    async def test_premium_once_without_consent(self):
        await self.client.post("/api/subscription/buy", headers={"Authorization": "Bearer telegram"})
        payload = self.create.await_args.args[0]
        self.assertEqual(payload["confirmation"]["return_url"], settings.BOT_LINK.rstrip("/") + "?startapp=billing")
        self.assertFalse(payload["save_payment_method"])
        self.check.return_value = yoo.PaymentInfo("succeeded", Decimal(PREMIUM_PRICE), "RUB", "ignored", None)
        before = datetime.utcnow()
        for _ in range(2):
            self.assertEqual((await self.client.get("/api/subscription/status/order")).json(), {"status": "success"})
        async with self.sessions() as db:
            user = await db.get(User, 1)
            start = user.premium_until - timedelta(days=PREMIUM_PERIOD_DAYS)
            self.assertTrue(before <= start <= datetime.utcnow())
            self.assertIsNone(user.yookassa_payment_method_id)
            self.assertEqual(user.balance, 0)

    async def test_renewal_consent_reminder_and_cancellation(self):
        consent = {"autorenew": {"terms_version": AUTORENEW_TERMS_VERSION, "period_days": PREMIUM_PERIOD_DAYS, "amount": PREMIUM_PRICE}}
        url = "/api/subscription/buy"
        self.assertEqual((await self.client.post(url, json=consent)).status_code, 409)
        settings.YOOKASSA_AUTORENEW = True
        self.assertEqual((await self.client.post(url + "?method=sbp", json=consent)).status_code, 409)
        self.assertEqual((await self.client.post(url, json=consent)).status_code, 200)
        self.assertTrue(self.create.await_args.args[0]["save_payment_method"])
        self.check.return_value = yoo.PaymentInfo("succeeded", Decimal(PREMIUM_PRICE), "RUB", "saved", None)
        await self.client.get("/api/subscription/status/order")
        now = datetime.utcnow()
        async with self.sessions() as db:
            user = await db.get(User, 1)
            user.premium_until = now
            await db.commit()
            self.assertIsNone(await subscriptions._prepare_renewal(db, 1, now))
            self.assertEqual(user.autorenew_reminded_for, now)
            self.assertIsNone(await subscriptions._prepare_renewal(db, 1, now + timedelta(hours=23)))
            attempt = await subscriptions._prepare_renewal(db, 1, now + timedelta(hours=25))
            self.assertIsNotNone(attempt)
        await self.client.post("/api/subscription/cancel")
        async with self.sessions() as db:
            user = await db.get(User, 1)
            self.assertIsNone(user.yookassa_payment_method_id)
            self.assertIsNotNone((await db.get(Payment, attempt)).renewal_canceled_at)
            self.assertEqual(user.premium_until, now)

    async def test_recurring_payment_uses_one_attempt_and_settles_once(self):
        now = datetime.utcnow()
        due = now - timedelta(minutes=5)
        async with self.sessions.begin() as db:
            consent = Payment(user_id=1, is_premium_subscription=True, success=True, amount=PREMIUM_PRICE,
                              premium_period_days=PREMIUM_PERIOD_DAYS, autorenew_consent_at=now - timedelta(days=30))
            db.add(consent)
            await db.flush()
            user = await db.get(User, 1)
            user.premium_until = user.autorenew_reminded_for = due
            user.autorenew_reminded_at = due - timedelta(days=1)
            user.autorenew_consent_payment_id = consent.id
            user.yookassa_payment_method_id = "saved"
        async with self.sessions() as db:
            attempt = await subscriptions._prepare_renewal(db, 1, now)
            self.assertIsNotNone(attempt)
            self.assertEqual(await subscriptions._prepare_renewal(db, 1, now), attempt)
            payment = await db.get(Payment, attempt)
            info = yoo.PaymentInfo("succeeded", Decimal(PREMIUM_PRICE), "RUB", None, None, renewal_key=payment.renewal_key)
            with (
                patch.object(subscriptions, "_create_recurring_payment", return_value="renewal") as create,
                patch.object(subscriptions, "_check_payment", return_value=info),
            ):
                await subscriptions._submit_renewal(db, attempt)
                await subscriptions._submit_renewal(db, attempt)
            create.assert_awaited_once()
            self.assertEqual(create.await_args.kwargs["renewal_key"], payment.renewal_key)
            self.assertTrue(payment.success)
            until = (await db.get(User, 1)).premium_until
            self.assertTrue(now <= until - timedelta(days=PREMIUM_PERIOD_DAYS) <= datetime.utcnow())

    async def test_checkout_link_and_unavailable_shop(self):
        checkout = uuid4()
        endpoint = f"/api/payment/checkout/{checkout}"
        with patch.object(payments, "async_redis", new_callable=AsyncMock) as redis:
            created = await self.client.post(f"/api/subscription/buy?checkout_id={checkout}&method=sbp",
                                             headers={"Authorization": "Bearer telegram"})
            redis.set.assert_awaited_once_with(f"yoo-checkout:{checkout}", created.json()["url"], ex=120, nx=True)
            redis.get.return_value = created.json()["url"]
            checkout_response = await self.client.get(endpoint)
            self.assertEqual(checkout_response.json()["url"], created.json()["url"])
            self.assertEqual(checkout_response.headers["cache-control"], "no-store")
            settings.SECRET_KEY = ""
            self.assertIsNone((await self.client.get(endpoint)).json()["url"])
            for path in ("/api/balance/topup", "/api/subscription/buy", "/api/gifts/buy"):
                response = await self.client.post(path, json={"amount": 100})
                self.assertEqual(response.status_code, 503)
            self.create.assert_awaited_once()

    async def test_only_app_domains_override_default_browser_return(self):
        for origin, expected in (
            ("https://my.example.org", "https://my.example.org/?page=billing"),
            ("https://app.example.org", "https://app.example.org/?page=billing"),
            ("https://direct.example.org", "https://direct.example.org/?page=billing"),
            ("https://app.example.org.invalid", "https://example.org/?page=billing"),
        ):
            await self.client.post("/api/subscription/buy", headers={"Origin": origin})
            self.assertEqual(self.create.await_args.args[0]["confirmation"]["return_url"], expected)
        settings.PAYMENT_RETURN_URL = "https://checkout.example.org/return"
        await self.client.post("/api/subscription/buy", headers={"Origin": "https://app.example.org"})
        self.assertEqual(self.create.await_args.args[0]["confirmation"]["return_url"], settings.PAYMENT_RETURN_URL)

    async def test_values_save_report_history_and_ownership(self):
        from backend.api.routers import reports, values

        self.app.include_router(values.router)
        self.app.include_router(reports.router)
        day = '2026-12-01'
        data = dict(date=day, text='Просьба коллеги', analyze=False)
        row = (await self.client.post('/api/diary', json=data)).json()['entry']
        path = f"/api/diary/{row['id']}/priority"
        mark = dict(value='Поддержка', topic='Просьба', version=row['version'])
        self.user_id = 2
        self.assertEqual((await self.client.post(path, json=mark)).status_code, 404)
        self.assertEqual((await self.client.get('/api/values')).json(), [])
        self.user_id = 1
        self.assertEqual((await self.client.post(path, json=mark)).json()['journey']['priority']['value'], 'Поддержка')
        self.assertEqual((await self.client.post(path, json=mark)).status_code, 409)
        self.assertEqual((await self.client.get('/api/values?period=week&today=2026-12-08')).json(), [])
        report = (await self.client.post('/api/values', json=dict(report_type='values', period='week', today=day))).json()
        self.assertIn('Поддержка', report['content'])
        self.assertEqual((await self.client.get('/api/journey')).json(),
                         {'has_entry': True, 'has_outcome': False, 'has_report': True})
        self.assertEqual((await self.client.get('/api/reports')).json(), [report])
        self.user_id = 2
        self.assertEqual((await self.client.get('/api/reports')).json(), [])
        self.assertFalse((await self.client.get('/api/journey')).json()['has_report'])
