import asyncio
import os
import unittest
from contextlib import asynccontextmanager
from datetime import date, datetime, timedelta
from unittest.mock import AsyncMock, patch

# Тесты используют SQLite и заглушку ИИ, внешние сервисы не нужны.
for key, value in {
    "BOT_TOKEN": "test-only-token", "WEB_APP_URL": "http://localhost", "ACCOUNT_ID": "test",
    "SECRET_KEY": "test", "BOT_LINK": "https://t.me/example", "REQUESTS_CHAT_ID": "1",
    "SUPPORT_CHAT_ID": "1", "POSTGRES_DB": "test", "POSTGRES_HOST": "localhost",
    "POSTGRES_PORT": "5432", "POSTGRES_USER": "test", "POSTGRES_PASSWORD": "test", "REDIS_PORT": "6379",
    "REDIS_DB": "0", "REDIS_HOST": "localhost", "REDIS_PASSWORD": "test",
}.items():
    os.environ.setdefault(key, value)

from fastapi import HTTPException
import httpx
from sqlalchemy import create_engine
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Session

from backend.analysis_results import format_test_results, load_analysis_test_results
from backend.api import ai_jobs
from backend.api.routers import diary, friends, portrait, reports
from backend.billing import reconcile_ai_charges
from backend.friends import friend_invite_link, inviter_from_payload
from backend.database.models import CompatibilityReport, Friendship
from backend.database.models import Category, ContentLog, DiaryEntry, PersonalityPortrait, Progress, Result, Test, TokenMovement, User


class SQLiteSession:
    def __init__(self, session):
        self.session = session

    async def execute(self, statement):
        return self.session.execute(statement)

    async def scalar(self, statement):
        return self.session.scalar(statement)

    def add(self, instance):
        if isinstance(instance, ContentLog):
            instance.id = 1
        self.session.add(instance)

    async def commit(self):
        self.session.commit()

    async def refresh(self, instance):
        self.session.refresh(instance)


class AnalysisResultsTest(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        engine = create_engine("sqlite://")
        self.addCleanup(engine.dispose)
        for model in (User, Category, Test, Progress, Result, DiaryEntry, PersonalityPortrait, ContentLog, TokenMovement, Friendship, CompatibilityReport):
            model.__table__.create(engine)
        self.db = Session(engine, expire_on_commit=False)
        self.addCleanup(self.db.close)
        self.session = SQLiteSession(self.db)

        first_day = datetime(2026, 10, 1)
        second_day = datetime(2026, 10, 2)
        self.db.add_all([
            User(id=1), User(id=2), User(id=3), User(id=4),
            Category(id=1, name="Личность", price=0, description=""),
            Category(id=2, name="Профориентация", price=0, description=""),
            Category(id=3, name="Пустая категория", price=0, description=""),
            Test(id=10, category_id=1, name="Копинг"),
            Test(id=11, category_id=2, name="Тип мотивации"),
            Test(id=12, category_id=1, name="Шкала самооценки"),
            Test(id=13, category_id=1, name="Чужой тест", description="Показывает привычные способы общения."),
            Result(id=1, test_id=11, range_from=0, range_to=4, name="Низкая мотивация"),
            Result(id=2, test_id=11, range_from=5, range_to=None, name="Сильная мотивация"),
            Progress(id=1, test_id=10, user_id=1, created_at=second_day, hardcode_value="Устаревший результат"),
            Progress(id=2, test_id=10, user_id=1, created_at=second_day, hardcode_value="Новый результат\nВторая шкала"),
            Progress(id=9, test_id=10, user_id=1, created_at=first_day, hardcode_value="Результат более ранней даты"),
            Progress(id=3, test_id=11, user_id=1, value=5),
            Progress(id=4, test_id=12, user_id=1, value=0),
            Progress(id=5, test_id=13, user_id=2, hardcode_value="Результат другого пользователя"),
            Progress(id=6, test_id=10, user_id=2, value=0),
            Progress(id=7, test_id=11, user_id=2, hardcode_value="  "),
            Progress(id=8, test_id=11, user_id=4, value=5),
            PersonalityPortrait(id=1, user_id=3, content="Портрет без результатов"),
            DiaryEntry(id=1, user_id=1, date=date.today(), event="Событие дневника", reaction="Реакция дневника"),
            DiaryEntry(id=2, user_id=2, date=date.today(), event="Событие", reaction="Реакция"),
            DiaryEntry(id=3, user_id=3, date=date.today(), event="Событие", reaction="Реакция"),
            DiaryEntry(id=4, user_id=4, date=date.today(), event="Событие", reaction="Реакция"),
        ])
        self.db.commit()

    async def test_loads_latest_results_for_each_test_across_categories(self):
        results = await load_analysis_test_results(self.session, 1)
        by_name = {result.name: result for result in results}
        self.assertCountEqual([result.name for result in results], ["Копинг", "Тип мотивации", "Шкала самооценки"])
        self.assertEqual(by_name["Копинг"].text, "Новый результат\nВторая шкала")
        self.assertEqual(by_name["Тип мотивации"].category, "Профориентация")
        self.assertIn("Сильная мотивация", by_name["Тип мотивации"].text)
        self.assertIn("5", by_name["Тип мотивации"].text)
        self.assertIn("0", by_name["Шкала самооценки"].text)
        self.assertEqual(await load_analysis_test_results(self.session, 2), [])
        self.assertEqual(await load_analysis_test_results(self.session, 3), [])
        context = format_test_results(results)
        for result in results:
            self.assertIn(result.name, context)
            self.assertIn(result.text, context)

    async def test_portrait_requires_every_test_including_all_career_tests(self):
        self.db.add_all([
            Progress(id=14, test_id=13, user_id=1, value=0),
            Test(id=14, category_id=2, name="Ещё один тест профориентации"),
        ])
        self.db.commit()
        with (
            patch.object(portrait, "ai_endpoint", return_value=("https://ai.example", "test")),
            patch.object(portrait, "start_ai_job", new_callable=AsyncMock) as start_job,
        ):
            with self.assertRaises(HTTPException) as error:
                await portrait.generate_personality_portrait({"id": 1}, self.session)
            self.assertEqual(error.exception.status_code, 400)
            start_job.assert_not_awaited()

            self.db.add(Progress(id=15, test_id=14, user_id=1, value=0))
            self.db.commit()
            response = await portrait.generate_personality_portrait({"id": 1}, self.session)
            self.assertEqual(response, {"status": "generating"})
            start_job.assert_awaited_once()

    async def test_portrait_retries_a_truncated_category_response(self):
        url = "https://example.test/chat/completions"
        request = httpx.Request("POST", url)
        client = AsyncMock()
        answers = [
            '{"lead": "Незаконченный вывод',
            '```JSON\n{"lead": "Тебе удобнее обдумать решение", "interpretation": "Ты обычно сначала собираешь детали."}\n```',
        ]
        client.post.side_effect = [
            httpx.Response(200, request=request, json={"choices": [{"message": {"content": answer}}]})
            for answer in answers
        ]

        interpretation = await portrait._interpret_category(client, url, "test", '{"category": "personality"}')

        self.assertEqual(interpretation, ("Тебе удобнее обдумать решение", "Ты обычно сначала собираешь детали."))
        self.assertEqual(client.post.await_count, 2)

    async def test_one_result_per_nonempty_category_is_enough(self):
        self.assertEqual(await load_analysis_test_results(self.session, 4), [])
        progress = Progress(id=14, test_id=10, user_id=4, value=0)
        self.db.add(progress)
        self.db.commit()

        results = await load_analysis_test_results(self.session, 4)
        self.assertCountEqual([result.name for result in results], ["Копинг", "Тип мотивации"])

        self.db.delete(progress)
        self.db.commit()
        self.assertEqual(await load_analysis_test_results(self.session, 4), [])

    async def test_diary_sends_all_results_without_holding_database_session(self):
        self.db.get(DiaryEntry, 1).journey = {"test_id": 11, "question": "Когда я чувствую усталость?"}
        self.db.commit()
        open_sessions = 0

        @asynccontextmanager
        async def database_session():
            nonlocal open_sessions
            open_sessions += 1
            try:
                yield self.session
            finally:
                open_sessions -= 1

        @asynccontextmanager
        async def ai_client(**kwargs):
            self.assertEqual(open_sessions, 0)
            yield client

        response = httpx.Response(200, json={"choices": [{"message": {"content": "75\n===\nРазбор"}}]})
        client = AsyncMock()
        client.post.return_value = response
        with (
            patch("backend.database.async_session", database_session),
            patch("httpx.AsyncClient", ai_client),
            patch.object(diary, "ai_endpoint", return_value=("https://ai.example", "test")),
            patch.object(ai_jobs, "charge", new_callable=AsyncMock, return_value=None) as charge,
            patch.object(diary, "award", new_callable=AsyncMock) as award,
        ):
            result = await diary.analyze_reaction(1, {"id": 1}, self.session)

        self.assertEqual(result["score"], 75)
        charge.assert_awaited_once_with(self.session, 1, "diary_answer")
        award.assert_awaited_once_with(1, "diary_answer", session=self.session)
        system_message, user_message = client.post.call_args.kwargs["json"]["messages"]
        self.assertTrue(system_message["content"].startswith(diary.DIARY_ANALYSIS_PROMPT + "\n\n"))
        self.assertNotIn("КАРТОЧКИ РАЗБОРА", system_message["content"])
        self.assertIn("Не проси оценивать состояние по шкале.", system_message["content"])
        self.assertIn(diary.DIARY_ANALYSIS_MISSING_TESTS, system_message["content"])
        self.assertTrue(system_message["content"].endswith(
            "ТЕСТЫ БЕЗ РЕЗУЛЬТАТА (укажи в «Зеркале» 1 из них)\n"
            "«Чужой тест» (Личность) — Показывает привычные способы общения."
        ))
        self.assertNotIn("Результат другого пользователя", system_message["content"])
        prompt = user_message["content"]
        self.assertIn("Вопрос к дневнику: Когда я чувствую усталость?", prompt)
        for text in ("Новый результат", "Вторая шкала", "Сильная мотивация", "Шкала самооценки", "Реакция дневника"):
            self.assertIn(text, prompt)
        self.assertNotIn("Результат другого пользователя", prompt)

    async def test_stand_requests_short_openings_but_stores_the_entire_analysis(self):
        @asynccontextmanager
        async def database_session():
            yield self.session

        text = "## Зеркало\n\n**Срок близко.** Ты волнуешься.\n\n> Вчера не удалось отдохнуть.\n\nЕщё одна мысль."
        client = AsyncMock()
        client.post.return_value = httpx.Response(200, json={"choices": [{"message": {"content": "75\n===\n" + text}}]})
        results = await load_analysis_test_results(self.session, 1, require_all_categories=False)
        with (
            patch("backend.database.async_session", database_session),
            patch("httpx.AsyncClient") as http,
            patch.object(diary, "ai_endpoint", return_value=("http://test-ember:8001/v1/chat/completions", "test")),
            patch.object(diary, "award", new_callable=AsyncMock),
        ):
            http.return_value.__aenter__.return_value = client
            result = await diary._run_reaction_analysis(1, 1, results)
        client.post.assert_awaited_once()
        system = client.post.call_args.kwargs["json"]["messages"][0]["content"]
        self.assertIn("КАРТОЧКИ РАЗБОРА", system)
        self.assertIn("до 180 знаков", system)
        self.assertIn("Тест об интересах не измеряет способности", system)
        self.assertNotIn(diary.DIARY_ANALYSIS_MISSING_TESTS, system)
        self.assertEqual(result["explanation"], text)
        self.assertEqual(self.db.get(DiaryEntry, 1).portrait_match_explanation, text)

    async def test_inclusive_report_days_and_long_diary_streak(self):
        today = date(2024, 3, 1)
        self.db.add_all([DiaryEntry(id=100 + i, user_id=1, date=today - timedelta(days=i),
                                    event="Событие", reaction="Ответ") for i in range(400)])
        self.db.commit()
        overview = await diary.get_diary_overview(today.isoformat(), {"id": 1}, self.session)
        self.assertEqual(overview["streak"], 400)
        self.assertEqual(len(overview["entries"]), 7)
        for period, days in [("week", 7), ("month", 30), ("3months", 90), ("year", 365)]:
            counted = await reports.count_report_entries(period, None, None, {"id": 1}, self.session, today)
            self.assertEqual(counted["count"], days)
        self.assertEqual(reports._period_bounds("custom", today, None, today), (today, today))
        with self.assertRaises(HTTPException):
            reports._period_bounds("custom", today, today - timedelta(days=1), today)

    async def test_streak_uses_local_writing_days_and_survives_until_tomorrow(self):
        # По Берлину это 28, 29 и дважды 30 марта. В ночь на 29-е часы переводят вперёд.
        self.db.add(User(id=5))
        for i, created in enumerate((
            datetime(2026, 3, 28, 21, 30), datetime(2026, 3, 28, 23, 30),
            datetime(2026, 3, 29, 22, 30), datetime(2026, 3, 30, 12),
        )):
            self.db.add(DiaryEntry(id=50 + i, user_id=5, created_at=created,
                                   date=date(2025, 1, 1), event="Воспоминание", reaction=""))
        self.db.commit()
        for today, active, written in [("2026-03-30", 3, True), ("2026-03-31", 3, False), ("2026-04-01", 0, False)]:
            overview = await diary.get_diary_overview(today, {"id": 5}, self.session, timezone="Europe/Berlin")
            self.assertEqual(overview, {"entries": [], "streak": active, "best_streak": 3, "streak_today": written})

    async def test_invalid_diary_answers_are_refunded_and_never_saved(self):
        @asynccontextmanager
        async def database_session():
            yield self.session

        with (
            patch("backend.database.async_session", database_session),
            patch("httpx.AsyncClient") as client,
            patch.object(diary, "ai_endpoint", return_value=("https://ai.example", "test")),
            patch.object(diary, "refund", new_callable=AsyncMock) as refund,
        ):
            for content, reason in [("72 === ", "stop"), ("72 === Обрезан", "length"), ("72", "stop"),
                                    ("101 === Текст", "stop"), ("70 === ...", "stop")]:
                client.return_value.__aenter__.return_value.post.return_value = httpx.Response(200, json={
                    "choices": [{"message": {"content": content}, "finish_reason": reason}],
                })
                self.assertIsNone(await diary._analyze_reaction_bg(1, 1, [], 42))
                refund.assert_awaited_once_with(1, 42)
                refund.reset_mock()
        self.assertIsNone(self.db.get(DiaryEntry, 1).portrait_match_score)

    async def test_recover_only_interrupted_debits_once(self):
        now = datetime.utcnow()
        self.db.get(User, 1).balance = 4953
        for i, overrides in enumerate([{}, {"completed_at": now}, {"refunded_at": now},
                                       {"created_at": now}, {"kind": "bonus"}], 1):
            values = dict(id=i, user_id=1, feature="diary_answer", kind="spend", amount=47,
                          created_at=now - timedelta(hours=1))
            self.db.add(TokenMovement(**(values | overrides)))
        self.db.commit()
        self.assertEqual(await reconcile_ai_charges(self.session, now), 1)
        self.assertEqual(await reconcile_ai_charges(self.session, now), 0)
        self.assertEqual(self.db.get(User, 1).balance, 5000)

    async def test_compatibility_requires_same_active_friendship(self):
        self.db.add(CompatibilityReport(id=1, user_id=2, friend_id=1, compat_type="friend", content="Текст"))
        link = Friendship(id=1, user_id=1, friend_id=2, status="pending")
        self.db.add(link)
        self.db.commit()
        request = friends.CompatibilityRequest(friend_id=2, type="friend")
        with patch.object(friends, "start_ai_job") as start:
            with self.assertRaises(HTTPException) as denied:
                await friends.generate_compatibility(request, {"id": 1}, self.session)
            self.assertEqual(denied.exception.status_code, 403)
            start.assert_not_called()
        link.status = "accepted"
        self.assertEqual((await friends.get_compatibility(2, {"id": 1}, self.session))["content"], "Текст")
        self.assertEqual(await friends.require_friendship(self.session, 2, 1), 1)
        for account_id in (1, 2):
            self.db.get(User, account_id).banned = True
            with self.assertRaises(HTTPException):
                await friends.get_compatibility(2, {"id": 1}, self.session)
            self.db.get(User, account_id).banned = False
        self.db.delete(link)
        self.db.commit()
        with self.assertRaises(HTTPException):
            await friends.get_compatibility(2, {"id": 1}, self.session)
        self.db.add(Friendship(id=2, user_id=1, friend_id=2, status="accepted"))
        with self.assertRaises(HTTPException):
            await friends.require_friendship(self.session, 1, 2, expected_id=1)

    def test_signed_friend_links_fit_telegram_payload(self):
        for uid in (-1, 1, 2**63 - 1):
            payload = friend_invite_link("https://t.me/example", uid).split("=")[1]
            self.assertLessEqual(len(payload), 64)
            self.assertEqual(inviter_from_payload(payload), uid)
            self.assertIsNone(inviter_from_payload(payload + "0"))
        self.assertEqual(inviter_from_payload("friend_1"), 1)

    async def test_diary_commits_free_reply_with_its_refund(self):
        user = self.db.get(User, 1)
        user.balance = 103
        movement = TokenMovement(id=1, user_id=user.id, kind="spend", feature="diary_answer", amount=47)
        self.db.add(movement)
        self.db.commit()
        test_results = await load_analysis_test_results(self.session, user.id, require_all_categories=False)

        @asynccontextmanager
        async def database_session():
            yield self.session

        @asynccontextmanager
        async def ai_client(**kwargs):
            yield client

        client = AsyncMock()
        client.post.return_value = httpx.Response(200, json={
            "choices": [{"message": {"content": "НЕТ\n===\nДля разбора не хватает деталей."}}],
        })
        with (
            patch("backend.database.async_session", database_session),
            patch("httpx.AsyncClient", ai_client),
            patch.object(diary, "ai_endpoint", return_value=("https://ai.example", "test")),
            patch.object(self.session, "commit", wraps=self.session.commit) as commit,
        ):
            result = await diary._analyze_reaction_bg(user.id, 1, test_results, movement.id)

        commit.assert_awaited_once()
        self.db.refresh(user)
        self.db.refresh(movement)
        self.assertEqual(result["score"], diary.NO_ANALYSIS_SCORE)
        self.assertEqual(self.db.get(DiaryEntry, 1).portrait_match_score, diary.NO_ANALYSIS_SCORE)
        self.assertEqual(user.balance, 150)
        self.assertIsNotNone(movement.refunded_at)
        self.assertIsNone(movement.completed_at)

    async def test_diary_memory_appends_once_without_charging_or_replacing_reply(self):
        entry = self.db.get(DiaryEntry, 1)
        entry.addition = "Сначала уточняю срок."
        entry.portrait_match_score = 60
        entry.portrait_match_explanation = "Первый ответ"
        self.db.commit()
        payload = {"text": "  Удалось уйти вовремя.  "}
        expected = "Сначала уточняю срок.\n\nУдалось уйти вовремя."
        with patch.object(diary, "start_ai_job") as start, patch.object(ai_jobs, "charge") as charge:
            for _ in range(2):
                result = await diary.add_diary_memory(1, payload, {"id": 1}, self.session)
                self.assertEqual(result, {"status": "success", "addition": expected, "analysis_started": False})
            start.assert_not_called()
            charge.assert_not_called()
        self.db.refresh(entry)
        self.assertEqual(entry.addition, expected)
        self.assertEqual(entry.portrait_match_score, 60)
        self.assertEqual(entry.portrait_match_explanation, "Первый ответ")
        self.assertEqual(self.db.query(DiaryEntry).count(), 4)

    async def test_diary_memory_checks_owner_text_and_total_size(self):
        for owner, text, status in [(2, "Итог", 404), (1, " ", 400), (1, "x" * (diary.MAX_DIARY_TEXT + 1), 413)]:
            with self.assertRaises(HTTPException) as error:
                await diary.add_diary_memory(1, {"text": text}, {"id": owner}, self.session)
            self.assertEqual(error.exception.status_code, status)
        entry = self.db.get(DiaryEntry, 1)
        self.assertIsNone(entry.addition)
        entry.addition = "я" * (diary.MAX_DIARY_ADDITIONS - 2)
        self.db.commit()
        with self.assertRaises(HTTPException) as error:
            await diary.add_diary_memory(1, {"text": "Х"}, {"id": 1}, self.session)
        self.assertEqual(error.exception.status_code, 413)

    async def test_diary_memory_waits_for_current_analysis_but_not_for_other_users(self):
        with patch.object(ai_jobs, "_active_users", {1, 2}) as active:
            with self.assertRaises(HTTPException) as error:
                await diary.add_diary_memory(1, {"text": "Итог"}, {"id": 1}, self.session)
            self.assertEqual(error.exception.status_code, 409)
            self.assertIsNone(self.db.get(DiaryEntry, 1).addition)
            active.remove(1)
            result = await diary.add_diary_memory(1, {"text": "Итог"}, {"id": 1}, self.session)
            self.assertEqual(result["addition"], "Итог")

    async def test_diary_addition_reloads_results_and_keeps_earlier_reply_as_context(self):
        entry = self.db.get(DiaryEntry, 1)
        entry.portrait_match_score = 50
        entry.portrait_match_explanation = "Прежний ответ по портрету"
        self.db.get(Progress, 2).hardcode_value = "Результат после повторного теста"
        self.db.add(Progress(id=14, test_id=13, user_id=1, value=0))
        self.db.commit()

        tasks = []

        def run_in_background(coroutine):
            task = asyncio.create_task(coroutine)
            tasks.append(task)
            return task

        @asynccontextmanager
        async def database_session():
            yield self.session

        @asynccontextmanager
        async def ai_client(**kwargs):
            yield client

        client = AsyncMock()
        client.post.return_value = httpx.Response(200, json={"choices": [{"message": {"content": "80\n===\nНовый разбор"}}]})
        with (
            patch("backend.database.async_session", database_session),
            patch("httpx.AsyncClient", ai_client),
            patch.object(diary, "ai_endpoint", return_value=("https://ai.example", "test")),
            patch.object(ai_jobs, "charge", new_callable=AsyncMock, return_value=None),
            patch.object(diary, "award", new_callable=AsyncMock),
            patch.object(ai_jobs, "run_in_background", run_in_background),
        ):
            result = await diary.add_diary_addition(1, {"text": "Дополнительная деталь"}, {"id": 1}, self.session)
            self.assertTrue(result["analysis_started"])
            await tasks[0]

        messages = client.post.call_args.kwargs["json"]["messages"]
        self.assertIn("Переданы результаты всех тестов актуального каталога приложения.", messages[0]["content"])
        self.assertNotIn(diary.DIARY_ANALYSIS_MISSING_TESTS, messages[0]["content"])
        self.assertIn("Чужой тест", messages[1]["content"])
        self.assertIn("Результат после повторного теста", messages[1]["content"])
        self.assertIn("Прежний ответ по портрету", messages[2]["content"])
        self.assertIn("Дополнительная деталь", messages[3]["content"])
        self.assertEqual(entry.portrait_match_explanation, "Новый разбор")

    async def test_diary_requires_one_result_before_charging(self):
        self.db.add(Progress(id=14, test_id=11, user_id=3, hardcode_value="  "))
        self.db.commit()
        with patch.object(ai_jobs, "charge", new_callable=AsyncMock) as charge:
            self.assertFalse(await diary._start_reaction_analysis(3, 3, self.session))
            with self.assertRaises(HTTPException) as error:
                await diary.analyze_reaction(3, {"id": 3}, self.session)
            self.assertEqual(error.exception.status_code, 400)
            self.assertIn("пройди любой тест", error.exception.detail)

        charge.assert_not_awaited()

    async def test_diary_allows_background_and_manual_analysis_after_one_career_test(self):
        reply = {"score": 75, "explanation": "Разбор"}
        with (
            patch.object(ai_jobs, "charge", new_callable=AsyncMock, return_value=None) as charge,
            patch.object(diary, "_analyze_reaction_bg", new_callable=AsyncMock, return_value=reply) as analyze,
        ):
            self.assertTrue(await diary._start_reaction_analysis(4, 4, self.session))
            await asyncio.sleep(0)
            response = await diary.analyze_reaction(4, {"id": 4}, self.session)

        self.assertEqual(response, {"status": "success", **reply})
        self.assertEqual(charge.await_count, 2)
        self.assertEqual(analyze.await_count, 2)
        for call in analyze.await_args_list:
            results = call.args[2]
            self.assertEqual([result.test_id for result in results], [11])
            self.assertIn("Сильная мотивация", results[0].text)

    async def test_all_report_types_send_all_results_without_a_portrait(self):
        self.db.get(DiaryEntry, 1).journey = {
            "question": "Вопрос из результата", "energy": "Меньше", "step": "Сделай передышку.",
            "outcome": "Без перемен",
        }
        self.db.commit()
        with (
            patch.object(reports, "ai_endpoint", return_value=("https://ai.example", "test")),
            patch.object(ai_jobs, "charge", new_callable=AsyncMock, return_value=None),
            patch.object(reports, "_generate_report_bg", new_callable=AsyncMock) as generate,
        ):
            for report_type in ("repeating_events", "effective_reactions", "energy", "competence"):
                with self.subTest(report_type=report_type):
                    req = reports.ReportGenerateRequest(period="all", report_type=report_type)
                    response = await reports.generate_report(req, {"id": 1}, self.session)
                    await asyncio.sleep(0)
                    self.assertEqual(response.status_code, 200)
                    prompt = generate.call_args.args[3]
                    self.assertIn("Сколько сил стало после события: Меньше", prompt)
                    self.assertIn("Как прошло: Без перемен", prompt)
                    self.assertNotIn("Вопрос из результата", prompt)
                    for text in ("Новый результат", "Вторая шкала", "Сильная мотивация", "Шкала самооценки", "Событие дневника"):
                        self.assertIn(text, prompt)
                    self.assertNotIn("Результат другого пользователя", prompt)

    async def test_report_generation_requests_more_tokens_and_refunds_incomplete_output(self):
        client = AsyncMock()
        db = AsyncMock(spec=AsyncSession)

        async def request_report(url, *, headers, json):
            # Модель исчерпывает стандартный лимит на рассуждениях.
            enough_tokens = json.get("max_tokens", 4096) >= 8192
            return httpx.Response(200, request=httpx.Request("POST", url), json={"choices": [{
                "finish_reason": "stop" if enough_tokens else "length",
                "message": {"content": "Полный отчёт" if enough_tokens else ""},
            }]})

        client.post.side_effect = request_report
        args = (1, "energy", "Энергия", "Записи дневника", None, date.today(), "https://ai.example", "test", 77, 10)
        with (
            patch("httpx.AsyncClient") as ai_client,
            patch("backend.database.async_session") as database_session,
            patch.object(reports, "complete_charge", new_callable=AsyncMock) as complete_charge,
            patch.object(reports, "refund", new_callable=AsyncMock) as refund,
        ):
            ai_client.return_value.__aenter__.return_value = client
            database_session.return_value.__aenter__.return_value = db
            report = await reports._generate_report(*args)

            self.assertEqual(report["report"].content, "Полный отчёт")
            complete_charge.assert_awaited_once_with(db, 10, feature="energy")
            db.commit.assert_awaited_once()

            client.post.side_effect = None
            for content in (None, "Начало отчёта"):
                with self.subTest(content=content):
                    refund.reset_mock()
                    client.post.return_value = httpx.Response(
                        200, request=httpx.Request("POST", "https://ai.example"),
                        json={"choices": [{"finish_reason": "length", "message": {"content": content}}]},
                    )
                    result = await reports._generate_report_bg(*args)

                    self.assertIn("detail", result)
                    refund.assert_awaited_once_with(1, 10)
            database_session.assert_called_once()

    async def test_all_report_types_require_results_in_every_category_before_charging(self):
        with patch.object(ai_jobs, "charge", new_callable=AsyncMock) as charge:
            for report_type in ("repeating_events", "effective_reactions", "energy", "competence"):
                req = reports.ReportGenerateRequest(period="all", report_type=report_type)
                for user_id in (2, 3, 4):
                    with self.subTest(report_type=report_type, user_id=user_id):
                        with self.assertRaises(HTTPException) as error:
                            await reports.generate_report(req, {"id": user_id}, self.session)
                        self.assertEqual(error.exception.status_code, 400)
                        self.assertIn("в каждой категории", error.exception.detail)
        charge.assert_not_awaited()

    async def test_report_rejects_oversized_history_before_charging(self):
        self.db.get(DiaryEntry, 1).event = "а" * (ai_jobs.MAX_AI_PROMPT_CHARS + 1)
        self.db.commit()
        req = reports.ReportGenerateRequest(period="all", report_type="energy")
        with patch.object(ai_jobs, "charge", new_callable=AsyncMock) as charge:
            with self.assertRaises(HTTPException) as error:
                await reports.generate_report(req, {"id": 1}, self.session)
        self.assertEqual(error.exception.status_code, 413)
        charge.assert_not_awaited()

    async def test_ai_jobs_limit_accounts_and_total_before_charging(self):
        release = asyncio.Event()

        async def job(charged):
            await release.wait()
            return charged

        session = AsyncMock(spec=AsyncSession)
        with (
            patch.object(ai_jobs, "MAX_ACTIVE_AI_JOBS", 1),
            patch.object(ai_jobs, "charge", new_callable=AsyncMock, return_value=None) as charge,
        ):
            first_job = await ai_jobs.start_ai_job(session, 1, "report", job)
            try:
                for user_id, status in ((1, 429), (2, 503)):
                    with self.assertRaises(HTTPException) as error:
                        await ai_jobs.start_ai_job(session, user_id, "diary_answer", job)
                    self.assertEqual(error.exception.status_code, status)
                charge.assert_awaited_once_with(session, 1, "report")
                session.commit.assert_awaited_once()
            finally:
                release.set()
                await first_job
            next_job = await ai_jobs.start_ai_job(session, 2, "report", job)
            await next_job

    async def test_ai_job_restores_credits_when_cancelled_and_releases_slot(self):
        started = asyncio.Event()

        async def cancelled_job(charged):
            started.set()
            await asyncio.Event().wait()

        session = AsyncMock(spec=AsyncSession)
        with (
            patch.object(ai_jobs, "charge", new_callable=AsyncMock, return_value=17),
            patch.object(ai_jobs, "refund", new_callable=AsyncMock) as refund,
        ):
            task = await ai_jobs.start_ai_job(session, 1, "report", cancelled_job)
            await started.wait()
            task.cancel()
            with self.assertRaises(asyncio.CancelledError):
                await task
        refund.assert_awaited_once_with(1, 17)
        self.assertNotIn(1, ai_jobs._active_users)

    async def test_busy_diary_addition_keeps_previous_entry_and_can_be_retried(self):
        entry = self.db.get(DiaryEntry, 1)
        entry.portrait_match_score = 60
        entry.portrait_match_explanation = "Предыдущий ответ"
        self.db.commit()
        with (
            patch.object(ai_jobs, "_active_users", {1}) as active,
            patch.object(ai_jobs, "charge", new_callable=AsyncMock, return_value=None) as charge,
            patch.object(diary, "_analyze_reaction_bg", new_callable=AsyncMock) as analyze,
        ):
            with self.assertRaises(HTTPException) as error:
                await diary.add_diary_addition(1, {"text": "Деталь"}, {"id": 1}, self.session)
            self.assertEqual(error.exception.status_code, 429)
            self.assertIsNone(entry.addition)
            self.assertEqual(entry.portrait_match_explanation, "Предыдущий ответ")
            charge.assert_not_awaited()
            analyze.assert_not_awaited()

            active.clear()
            result = await diary.add_diary_addition(1, {"text": "Деталь"}, {"id": 1}, self.session)
            self.assertTrue(result["analysis_started"])
            self.assertEqual(result["addition"], "Деталь")
            await asyncio.sleep(0)
            analyze.assert_awaited_once()
