"""Запись по ссылке, разграничение ролей и независимость данных клиента и кабинета."""
import unittest
from unittest.mock import patch

import httpx
from fastapi import FastAPI
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from backend.api.routers import consultations
from deploy.testing import cabinet


class LocalSession:
    # Не требуется доступ к PostgreSQL, Redis или сетевым службам.
    def __init__(self, session):
        self.session = session

    async def execute(self, query):
        return self.session.execute(query)

    async def scalar(self, query):
        return self.session.scalar(query)

    async def commit(self):
        self.session.commit()


class Consultations(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.db = create_engine("sqlite://")
        self.addCleanup(self.db.dispose)
        with self.db.begin() as conn:
            conn.exec_driver_sql("PRAGMA foreign_keys=ON")
            conn.exec_driver_sql("CREATE TABLE users (id INTEGER PRIMARY KEY, banned BOOLEAN DEFAULT 0)")
            conn.exec_driver_sql("INSERT INTO users (id) VALUES (1), (2), (3), (4)")
            cabinet.schema.create_all(conn)
        self.enterContext(patch.object(consultations, 'limit'))
        app = FastAPI()
        app.include_router(cabinet.router)
        self.uid = 1

        async def db():
            with Session(self.db) as session:
                yield LocalSession(session)

        app.dependency_overrides[cabinet.validate_twa_data] = lambda: {"id": self.uid}
        app.dependency_overrides[cabinet.get_session] = db
        self.api = await self.enterAsyncContext(httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url='https://test.local/api/cabinet/',
            headers={"Origin": "https://test.local", "X-ABC-CSRF": "1"},
        ))
        self.form = {"date": "2090-10-10T12:00", "host": "Света", "kind": "private", "title": "Сон"}

    async def create(self):
        response = await self.api.post("meetings", json=self.form)
        self.assertEqual(response.status_code, 201, response.text)
        self.url = "meetings/" + response.json()["id"]
        self.token = (await self.api.get(self.url)).json()["token"]
        self.booking = {"alias": "Клиент", "token": self.token, "consent": True}

    async def join(self, uid, name):
        self.uid = uid
        response = await self.api.post("meetings/book", json={**self.booking, "alias": name})
        self.assertEqual(response.status_code, 201, response.text)
        self.assertEqual(response.json()["stage"], "pending")
        self.uid = 1
        members = (await self.api.get(self.url)).json()["members"]
        return self.url + "/participants/" + next(p["id"] for p in members if p["alias"] == name)

    async def preview(self):
        return await self.api.post("meetings/preview", json={"token": self.token})

    async def test_private_invitation_reopens_only_own_active_booking(self):
        await self.create()
        decision = await self.join(2, "Клиент")
        self.assertIsNone((await self.api.get(self.url)).json()["token"])
        self.uid = 3
        self.assertEqual((await self.preview()).status_code, 410)
        self.assertEqual((await self.api.post("meetings/book", json=self.booking)).status_code, 410)
        self.uid = 2
        pending = (await self.preview()).json()
        self.assertEqual(pending["stage"], "pending")
        self.assertEqual(self.url, "meetings/" + pending["id"])
        self.assertEqual(set(pending), {"id", "kind", "date", "host", "title", "stage"})
        self.assertEqual((await self.api.post("meetings/book", json=self.booking)).status_code, 410)
        self.uid = 1
        await self.api.post(decision, json={"accept": True})
        self.uid = 2
        with patch.object(consultations, "now_msk", return_value=self.form["date"]):
            self.assertEqual((await self.preview()).json()["stage"], "accepted")
        await self.api.post(self.url + "/leave")
        self.assertEqual((await self.preview()).status_code, 410)
        self.uid = 3
        self.assertEqual((await self.api.post("meetings/book", json=self.booking)).status_code, 410)

    async def test_legacy_private_link_without_token_is_not_guessed(self):
        await self.create()
        await self.join(2, "Клиент")
        with self.db.begin() as conn:
            conn.execute(consultations.meetings.update().values(token=None))
        self.uid = 2
        self.assertEqual((await self.preview()).status_code, 410)
        self.assertEqual((await self.api.get(self.url)).json()["stage"], "pending")

    async def test_cancelled_booking_does_not_affect_a_new_invitation(self):
        await self.create()
        await self.join(2, "Клиент")
        previous = self.token
        self.uid = 2
        self.assertEqual((await self.api.post(self.url + "/leave")).json()["stage"], "left")
        self.uid = 1
        await self.create()
        self.assertNotEqual(previous, self.token)
        self.uid = 2
        self.assertEqual((await self.preview()).status_code, 200)
        await self.join(2, "Клиент")
        self.uid = 2
        self.assertEqual((await self.preview()).json()["stage"], "pending")
        self.assertEqual((await self.api.post("meetings/preview", json={"token": previous})).status_code, 410)

    async def test_group_link_after_start_requires_active_participation(self):
        self.form["kind"] = "group"
        await self.create()
        decision = await self.join(2, "Клиент")
        await self.api.post(decision, json={"accept": True})
        with patch.object(consultations, "now_msk", return_value=self.form["date"]):
            self.uid = 2
            self.assertEqual((await self.preview()).json()["stage"], "accepted")
            self.uid = 3
            self.assertEqual((await self.preview()).status_code, 410)
            self.assertEqual((await self.api.post("meetings/book", json=self.booking)).status_code, 410)
            self.uid = 1
            await self.api.post(decision, json={"accept": False})
            self.uid = 2
            self.assertEqual((await self.preview()).status_code, 410)

    async def test_declared_fields_consent_and_origin(self):
        self.assertEqual((await self.api.post("meetings", json=self.form,
                                             headers={"Origin": "https://other.local"})).status_code, 403)
        for invalid in [{"owner": 2}, {"date": "2021-10-01T10:00"}, {"title": " "}, {"date": "2090-02-31T12:00"}]:
            self.assertEqual((await self.api.post("meetings", json={**self.form, **invalid})).status_code, 422)
        await self.create()
        self.assertEqual((await self.api.post("meetings/book", json=self.booking)).status_code, 400)
        self.uid = 2
        for invalid in [{"consent": False}, {"consent": "true"}, {"alias": ""}, {"diary": "entry"}]:
            response = await self.api.post("meetings/book", json={**self.booking, **invalid})
            self.assertEqual(response.status_code, 422)
        info = (await self.api.post("meetings/preview", json={"token": self.token})).json()
        self.assertEqual(set(info), {"date", "host", "kind", "id", "title"})
        self.assertEqual((await self.api.get(self.url)).status_code, 404)
        self.uid = 1
        self.assertEqual((await self.api.get("https://test.local/api/cabinet")).json(), [])

    async def test_one_private_appointment(self):
        await self.create()
        decision = await self.join(2, "Клиент")
        lead = (await self.api.get("https://test.local/api/cabinet")).json()[0]
        self.assertEqual(lead["registration"], "pending")
        payload = {k: lead[k] for k in cabinet.EditLead.model_fields}
        payload.update(note="Не для клиента", date="2081-01-01T00:00")
        save = await self.api.put(lead['id'], json=payload)
        self.assertEqual(save.json()["date"], self.form["date"])
        self.uid = 2
        self.assertNotIn("Не для клиента", (await self.api.get(self.url)).text)
        self.assertEqual((await self.api.get("https://test.local/api/cabinet")).json(), [])
        self.assertEqual((await self.api.get("meetings?hosting=true")).json(), [])
        self.assertEqual((await self.api.post(decision, json={"accept": True})).status_code, 404)
        self.assertEqual((await self.api.post(self.url + "/messages", json={"body": "hi"})).status_code, 403)
        self.uid = 3
        self.assertEqual((await self.api.post("meetings/book", json=self.booking)).status_code, 410)
        self.assertEqual((await self.api.get(self.url)).status_code, 404)
        self.uid = 1
        await self.api.post(decision, json={"accept": True})
        self.assertEqual((await self.api.post(decision, json={"accept": True})).status_code, 409)
        msg = self.url + "/messages"
        await self.api.post(msg, json={"body": "Привет"})
        self.uid = 2
        self.assertEqual((await self.api.delete(msg + "/1")).status_code, 404)
        self.assertEqual((await self.api.post(msg, json={"body": "Здравствуйте"})).status_code, 201)
        view = (await self.api.get(self.url)).json()
        self.assertEqual([x["mine"] for x in view["messages"]], [False, True])
        self.assertTrue({"token", "members", "account", "lead"}.isdisjoint(view))
        self.assertEqual((await self.api.post(self.url + "/close")).status_code, 404)
        await self.api.post(self.url + "/leave")
        self.assertEqual((await self.api.get(self.url)).json()["messages"], [])
        self.uid = 1
        self.assertEqual((await self.api.post(self.url + "/close")).status_code, 204)
        self.assertEqual((await self.api.get(self.url)).status_code, 404)

    async def test_group_before_and_after_admission(self):
        self.form["kind"] = "group"
        await self.create()
        decision = await self.join(2, "Первый")
        await self.api.post(decision, json={"accept": True})
        msg = self.url + "/messages"
        await self.api.post(msg, json={"body": "Начало"})
        later = await self.join(3, "Второй")
        await self.api.post(later, json={"accept": True})
        self.uid = 2
        await self.api.post(msg, json={"body": "Рад встрече"})
        self.uid = 3
        view = (await self.api.get(self.url)).json()
        self.assertEqual([m["body"] for m in view["messages"]], ["Рад встрече"])
        self.assertEqual((await self.api.get(self.url + "?before=2")).json()["messages"], [])
        self.assertEqual((await self.api.delete(msg + "/2")).status_code, 404)
        self.uid = 1
        self.assertEqual((await self.api.delete(msg + "/2")).status_code, 204)
        await self.api.post(later, json={"accept": False})
        self.uid = 3
        self.assertEqual((await self.api.post(msg, json={"body": "Пишу"})).status_code, 403)
