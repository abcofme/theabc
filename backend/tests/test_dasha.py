import asyncio
import unittest
from unittest.mock import AsyncMock, patch

from fastapi import FastAPI
from fastapi.testclient import TestClient

from backend.api.routers import dasha


class DashaQueueTest(unittest.TestCase):
    def setUp(self):
        self.store = self.enterContext(patch.object(dasha, "async_redis", AsyncMock()))
        self.store.exists.return_value = False
        self.store.get.return_value = None
        app = FastAPI()
        app.include_router(dasha.router)
        for key, value in (
            ("TOKEN", "test-token"),
            ("online_until", float("inf")),
            ("queue", asyncio.Queue(maxsize=4)),
            ("waiting", {}),
            ("working", set()),
            ("results", {}),
            ("recent", dasha.deque()),
        ):
            self.enterContext(patch.object(dasha, key, value))
        site = f"https://{dasha.HOST}"
        self.client = self.enterContext(TestClient(app, base_url=site, headers={"origin": site}))
        self.auth = {"Authorization": "Bearer test-token"}
        self.order = {"text": "Розовый самолёт", "mode": "toy"}

    def test_round_trip(self):
        key = self.client.post("/magic/order", json=self.order).json()["id"]
        self.assertEqual(self.client.get("/magic/status/" + key).json(), {"ready": False, "queued": True})
        self.assertEqual(self.client.post("/magic/take", headers=self.auth).json(), {"id": key, **self.order})
        self.assertEqual(self.client.get("/magic/status/" + key).json(), {"ready": False})
        self.assertEqual(
            self.client.post("/magic/finish/" + key, headers=self.auth, content=b"[]\nwrong").status_code, 422
        )
        model = b"glTFdata"
        self.assertEqual(
            self.client.post(
                "/magic/finish/" + key, headers=self.auth, content=b'["jump"]\n' + model
            ).status_code,
            200,
        )
        self.assertEqual(
            self.client.get("/magic/status/" + key).json(), {"ready": True, "moves": ["jump"], "model": True}
        )
        self.assertEqual(self.client.get("/magic/model/" + key).content, model)
        location = f"dasha:pickup:{key}"
        self.store.setex.assert_awaited_once_with(location, dasha.PICKUP_SECONDS, model)
        dasha.expire(key)
        self.store.exists.return_value = True
        self.store.get.return_value = model
        self.assertTrue(self.client.get("/magic/status/" + key).json()["model"])
        self.assertEqual(self.client.get("/magic/model/" + key).content, model)
        self.store.get.assert_awaited_once_with(location)
        self.assertEqual(
            self.client.post(
                "/magic/collected/" + key, headers={"origin": "https://other.invalid"}
            ).status_code,
            403,
        )
        self.store.delete.assert_not_awaited()
        self.assertEqual(self.client.post("/magic/collected/" + key).status_code, 200)
        self.store.delete.assert_awaited_once_with(location)
        self.store.exists.return_value = False
        self.store.get.return_value = None
        self.assertEqual(self.client.get("/magic/status/" + key).status_code, 404)
        self.assertEqual(self.client.get("/magic/model/" + key).status_code, 404)

    def test_auth_and_limits(self):
        self.assertEqual(self.client.post("/magic/take").status_code, 403)
        self.assertEqual(self.client.post("/magic/finish/fake").status_code, 403)
        self.assertEqual(
            self.client.post(
                "/magic/order", json=self.order, headers={"origin": "https://other.invalid"}
            ).status_code,
            403,
        )
        self.assertEqual(
            self.client.post("/magic/order", json=self.order, headers={"host": "other.invalid"}).status_code,
            404,
        )
        self.assertEqual(
            self.client.post("/magic/order", json=dict(self.order, text="x" * 101)).status_code, 422
        )
        self.assertEqual(self.client.post("/magic/order", json=dict(self.order, mode="other")).status_code, 422)
        with patch.object(dasha, "online_until", 0):
            self.assertEqual(self.client.post("/magic/order", json=self.order).status_code, 503)
        for _ in range(4):
            self.assertEqual(self.client.post("/magic/order", json=self.order).status_code, 200)
        self.assertEqual(self.client.post("/magic/order", json=self.order).status_code, 429)
