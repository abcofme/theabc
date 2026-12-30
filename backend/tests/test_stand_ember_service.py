import json
import os
import unittest
from unittest.mock import patch

import httpx

from backend.api.ai_jobs import MAX_AI_PROMPT_CHARS
from backend.api.common import AI_MODEL
from deploy.testing import ember, ember_service as service


class StandEmberService(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.target = "https://agent.timeweb.cloud/example/chat/completions"
        self.secret = "a" * 32
        self.enterContext(patch.dict(os.environ, {
            "EMBER_SECRET": self.secret, "EMBER_AI_URL": self.target, "EMBER_AI_TOKEN": "provider-token",
        }))
        self.api = await self.enterAsyncContext(httpx.AsyncClient(
            transport=httpx.ASGITransport(app=service.app), base_url="http://test-ember:8001",
            headers={"Authorization": "Bearer " + self.secret},
        ))
        self.received = []
        self.choice = {"finish_reason": "stop", "message": {"content": "ответ"}}
        self.status = 200

        def handle(request):
            self.received.append(request)
            return httpx.Response(self.status, json={"choices": [self.choice], "private": "do not forward"},
                                  headers={"Location": "https://example.test/other", "x-private": "secret"})

        original = httpx.AsyncClient
        self.enterContext(patch.object(service.httpx, "AsyncClient", side_effect=lambda **kw: original(
            **kw, transport=httpx.MockTransport(handle),
        )))
        self.path = "/v1/chat/completions"
        self.job = {"model": AI_MODEL, "messages": [{"role": "user", "content": "текст"}]}

    async def test_real_request_shapes_and_separate_auth(self):
        self.assertEqual(service.MAX_CHARS, MAX_AI_PROMPT_CHARS)
        roles = ["system", "user", "assistant", "user"]
        for shape, limit in [(["user"], 16000), (roles[:2], 16000), (roles[:2], None),
                             (roles[:2], 8192), (roles, 8192),
                             (roles[:2] + ["assistant", "user"] * 32, 850)]:
            payload = {"model": AI_MODEL, "messages": [{"role": r, "content": "текст"} for r in shape]}
            if limit:
                payload["max_tokens"] = limit
            response = await self.api.post(self.path, json=payload, headers={"X-User": "ignored"})
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.json(), {"choices": [self.choice]})
            self.assertNotIn("x-private", response.headers)
            request = self.received[-1]
            self.assertEqual(str(request.url), self.target)
            self.assertEqual(request.headers["Authorization"], "Bearer provider-token")
            self.assertNotIn("x-user", request.headers)
            self.assertEqual(json.loads(request.content), payload)

    async def test_no_access_without_internal_secret_and_configured_agent(self):
        for path in (self.path, "/links", "/campfire"):
            for auth in ("", "Bearer wrong", "Bearer provider-token"):
                response = await self.api.post(path, headers={"Authorization": auth}, json=self.job)
                self.assertEqual(response.status_code, 404)
        for url in ("http://agent.timeweb.cloud/chat/completions", "https://another.example/chat/completions",
                    "https://agent.timeweb.cloud:9000/chat/completions", self.target + "?extra=1"):
            with patch.dict(os.environ, EMBER_AI_URL=url):
                self.assertEqual((await self.api.get("/health")).status_code, 503)
                self.assertEqual((await self.api.post(self.path, json=self.job)).status_code, 404)
        self.assertFalse(self.received)

    async def test_requests_are_bounded_and_no_secrets_in_validation_errors(self):
        for extra in ({"model": "other"}, {"url": self.target}, {"stream": True}, {"max_tokens": 16001},
                      {"max_tokens": True}, {"messages": [{"role": "assistant", "content": "текст"}]},
                      {"messages": [{"role": r, "content": "текст"} for r in ("system", "user", "system", "user")]}):
            response = await self.api.post(self.path, json={**self.job, **extra})
            self.assertEqual(response.status_code, 422)
            self.assertNotIn("текст", response.text)
        messages = [{"role": role, "content": "я" * 60001} for role in ("system", "user")]
        self.assertEqual((await self.api.post(self.path, json={**self.job, "messages": messages})).status_code, 413)
        self.assertEqual((await self.api.post("/links", json={"data": "1" * 160001})).status_code, 413)
        self.assertFalse(self.received)

    async def test_no_fallback_or_redirect_and_finish_preserved(self):
        self.choice["finish_reason"] = "length"
        self.assertEqual((await self.api.post(self.path, json=self.job)).json()["choices"][0]["finish_reason"], "length")
        for code in (302, 404, 429, 500):
            self.status = code
            response = await self.api.post(self.path, json=self.job)
            self.assertEqual(response.status_code, 404 if code == 404 else 503)
            self.assertNotIn("private", response.text)
        self.assertEqual(len(self.received), 5)

    async def test_links_and_campfire_keep_their_own_response_contracts(self):
        self.assertFalse(ember.search.include_unanswered)
        self.choice["message"]["content"] = "[]"
        data = {"entries": [{"id": 123, "date": "2026-12-29", "text": "Я напевал, пока ждал."}], "tests": []}
        self.assertEqual((await self.api.post("/links", json=data)).json(), {"cards": []})
        self.assertNotIn('"id"', json.loads(self.received[-1].content)["messages"][0]["content"])
        reply = {"reply": "Что вспомнилось?", "summary": "Я напевал."}
        self.choice["message"]["content"] = json.dumps(reply)
        self.assertEqual((await self.api.post("/campfire", json={"words": "я напевал"})).json(), reply)
