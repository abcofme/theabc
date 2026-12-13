import os
import unittest
from datetime import datetime, timedelta

from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

for key, value in {
    "BOT_TOKEN": "12345:test", "WEB_APP_URL": "http://localhost", "BOT_LINK": "https://t.me/example",
    "REQUESTS_CHAT_ID": "1", "SUPPORT_CHAT_ID": "1", "POSTGRES_DB": "test", "POSTGRES_HOST": "localhost",
    "POSTGRES_PORT": "5432", "POSTGRES_USER": "test", "POSTGRES_PASSWORD": "test",
    "REDIS_HOST": "localhost", "REDIS_PORT": "6379", "REDIS_DB": "0", "REDIS_PASSWORD": "test",
    "ACCOUNT_ID": "test", "SECRET_KEY": "test",
}.items():
    os.environ.setdefault(key, value)

from backend.api.routers import admin
from backend.database.models import Answer, Category, Question, Result, Test, User
from backend.database.patterns.result import result_for_points
from backend.telegram.views.hardcoded_tests import test_belov as belov, test_shmisheck as shmisheck


class AdminAccessTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        engine = create_engine("sqlite://")
        self.addCleanup(engine.dispose)
        User.__table__.create(engine)
        self.db = Session(engine, expire_on_commit=False)
        self.addCleanup(self.db.close)
        self.paid_until = datetime.utcnow() + timedelta(days=30)
        self.db.add_all([User(id=1, admin=True), User(id=2, username="demoXname"),
                         User(id=3, username="Demo_name", premium_until=self.paid_until)])
        self.db.commit()

    async def get(self, *args, **kwargs):
        return self.db.get(*args, **kwargs)

    async def execute(self, query):
        return self.db.execute(query)

    async def commit(self):
        self.db.commit()

    async def test_exact_username_and_existing_period(self):
        req = admin.GrantDemoRequest(username_or_id=" @demo_name ", days=7)
        response = await admin.admin_grant_demo(req, {"id": 1}, self)
        self.assertEqual(response["target"]["id"], "3")
        self.assertEqual(self.db.get(User, 3).premium_until, self.paid_until)
        self.assertIsNone(self.db.get(User, 2).premium_until)
        await admin.admin_grant_access(admin.AdminGrantRequest(target_username="3", grant_type="premium"), {"id": 1}, self)
        self.assertEqual(self.db.get(User, 3).premium_until.year, 2099)
        await admin.admin_revoke_access(admin.AdminRevokeRequest(target_username="@demo_name", revoke_type="premium"), {"id": 1}, self)
        self.assertIsNone(self.db.get(User, 3).premium_until)

    async def test_ambiguous_or_changed_account_is_not_modified(self):
        with self.assertRaises(HTTPException) as changed:
            await admin.resolve_target(self, "demo_name", expected_id=2, lock=True)
        self.assertEqual(changed.exception.status_code, 409)
        self.db.add(User(id=4, username="DEMO_NAME"))
        self.db.commit()
        with self.assertRaises(HTTPException) as duplicate:
            await admin.resolve_target(self, "demo_name")
        self.assertEqual(duplicate.exception.status_code, 409)
        self.assertEqual((await admin.resolve_target(self, "4")).id, 4)

    async def test_editing_belov_metadata_keeps_all_keys_and_ids(self):
        for model in (Category, Test, Question, Answer, Result):
            model.__table__.create(self.db.bind)
        self.db.add(Category(id=1, name="Категория", description="", price=0))
        self.db.add(Test(id=5, name="Белов", category_id=1, hardcode_test="БЕЛОВ", questions=[
            Question(id=i, name=str(i), answers=[
                Answer(id=i * 2 + j, name=label, hardcode_value=i, value=j)
                for j, label in enumerate(["Нет", "Да"])
            ]) for i in range(1, 81)
        ]))
        self.db.commit()
        data = await admin.get_admin_test_details(5, {"id": 1}, self)
        data["description"] = "Новое описание"
        await admin.update_admin_test(5, admin.TestCreate(**data), {"id": 1}, self)
        keys = self.db.query(Answer.id, Answer.hardcode_value).order_by(Answer.id).all()
        self.assertEqual(keys, [(i, i // 2) for i in range(2, 162)])
        data["questions"].pop()
        with self.assertRaises(HTTPException) as error:
            await admin.update_admin_test(5, admin.TestCreate(**data), {"id": 1}, self)
        self.assertEqual(error.exception.status_code, 409)

    def test_scoring_polarity_and_open_range(self):
        yes = [Answer(name="Да", hardcode_value=i) for i in range(1, 89)]
        no = [Answer(name="Нет", hardcode_value=i) for i in range(1, 89)]
        self.assertNotEqual(shmisheck(yes), shmisheck(no))
        self.assertIn("Недостаточно данных", belov(no[:80]))
        self.assertEqual(belov(yes[:80]).count("25 %"), 4)
        Result.__table__.create(self.db.bind)
        self.db.add(Result(id=1, name="Результат", range_from=1, range_to=None, test_id=1))
        self.assertEqual(self.db.scalar(result_for_points(1, 200)).id, 1)
        self.assertIsNone(self.db.scalar(result_for_points(1, 0)))

    def test_editor_and_import_validate_questions(self):
        a = {"text": "Да", "value": 1}
        for answers in ([], [a], [a, {"text": " да ", "value": 0}], [a, {"text": " ", "value": 2}]):
            with self.assertRaises(ValueError):
                admin.QuestionCreate(text="Вопрос", answers=answers)
        q = admin.QuestionCreate(text="Вопрос", answers=[a, {"text": "Нет", "value": 0},
                                                          {"text": "Иногда", "value": 2}])
        self.assertEqual(q.answers[2].name, "Иногда")
