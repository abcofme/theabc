import os
import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

for key, value in {
    "BOT_TOKEN": "test-only-token", "WEB_APP_URL": "http://localhost", "ACCOUNT_ID": "test",
    "SECRET_KEY": "test", "BOT_LINK": "https://t.me/example", "REQUESTS_CHAT_ID": "1",
    "SUPPORT_CHAT_ID": "1", "POSTGRES_DB": "test", "POSTGRES_HOST": "localhost",
    "POSTGRES_PORT": "5432", "POSTGRES_USER": "test", "POSTGRES_PASSWORD": "test",
    "REDIS_PORT": "6379", "REDIS_DB": "0", "REDIS_HOST": "localhost", "REDIS_PASSWORD": "test",
}.items(): os.environ.setdefault(key, value)

import httpx
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient
from pydantic import SecretStr
from starlette.datastructures import QueryParams
from backend.api.common import get_session
from backend.api.security import validate_twa_data
from backend.api.routers import codex
from backend.codex_access import codex_username


class AccessTests(unittest.TestCase):
    def setUp(self):
        self.user = SimpleNamespace(id=1, username="renamed", admin=True, banned=False)
        self.db = SimpleNamespace(get=AsyncMock(side_effect=lambda *a, **k: self.user), commit=AsyncMock())
        self.mapping = patch.object(codex.settings, "CODEX_ACCOUNTS", {"key_crp": 1, "ingenfrid": 2})
        self.mapping.start()
        self.forward = AsyncMock(return_value={"ok": True})
        self.patch = patch.object(codex, "forward", self.forward); self.patch.start()
        app = FastAPI(); app.include_router(codex.router)
        app.dependency_overrides[validate_twa_data] = lambda: {"id": self.user.id, "username": "key_crp"}
        app.dependency_overrides[get_session] = lambda: self.db
        self.client = TestClient(app)

    def tearDown(self):
        self.client.close(); self.patch.stop(); self.mapping.stop()

    def test_both_operators_share_the_same_upstream_and_identity_is_bound_to_id(self):
        for user_id in (1, 2):
            self.user.id = user_id
            response = self.client.get('/api/admin/codex/projects')
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.headers['cache-control'], 'private, no-store')
            self.assertEqual(self.forward.call_args.args[:3], ('GET', '/projects', None))
        self.user.id = 3; self.user.username = 'key_crp'
        self.assertEqual(self.client.get('/api/admin/codex/projects').status_code, 403)

    def test_non_admin_banned_and_unmapped_admin_cannot_read_or_mutate(self):
        for changes in ({'admin': False}, {'banned': True}, {'id': 42}):
            previous = vars(self.user).copy(); vars(self.user).update(changes)
            for path, data in [('projects', {}), ('threads/x/turns', {'text': 'task'}),
                               (f'projects/{codex.CRM_PROJECT}/review/approve', {'reviewId': 'version'})]:
                self.assertEqual(self.client.post('/api/admin/codex/' + path, json=data).status_code, 403)
            self.assertEqual(self.client.get('/api/admin/codex/status').status_code, 403)
            vars(self.user).update(previous)
        self.forward.assert_not_called()

    def test_real_auth_dependency_rejects_anonymous_requests(self):
        self.client.app.dependency_overrides.pop(validate_twa_data)
        self.assertEqual(self.client.get('/api/admin/codex/status').status_code, 401)
        self.forward.assert_not_called()

    def test_prompt_model_effort_stop_and_approval_are_forwarded(self):
        cases = [('threads', {'projectId': 'project', 'title': 'Задача'}),
                 ('threads/thread/turns', {'text': 'Проверь код', 'model': 'gpt-test', 'effort': 'high'}),
                 ('threads/thread/stop', {}), ('threads/thread/approvals/a', {'decision': 'decline'}),
                 ('projects/project/deploy', {})]
        for path, payload in cases:
            response = self.client.post('/api/admin/codex/' + path, json=payload)
            self.assertEqual(response.status_code, 200, response.text)
            self.assertEqual(self.forward.call_args.args[:3], ('POST', '/' + path, payload))

    def test_azbuka_review_is_supported_with_server_derived_actor(self):
        path = f'/api/admin/codex/projects/{codex.ABC_PROJECT}/review/open'
        self.assertEqual(self.client.post(path, json={'reviewId': 'version'}).status_code, 200)
        self.assertEqual(self.forward.call_args.args[2], {'reviewId': 'version', 'reviewer': 'key_crp'})

    def test_review_actor_is_server_derived_and_other_projects_have_no_review(self):
        path = f'/api/admin/codex/projects/{codex.CRM_PROJECT}/review/approve'
        for user_id, username in [(1, 'key_crp'), (2, 'ingenfrid')]:
            self.user.id = user_id
            self.assertEqual(self.client.post(path, json={'reviewId': 'version'}).status_code, 200)
            self.assertEqual(self.forward.call_args.args[2], {'reviewId': 'version', 'reviewer': username})
        self.forward.reset_mock()
        self.assertEqual(self.client.post(path, json={'reviewId': 'version', 'reviewer': 'key_crp'}).status_code, 400)
        self.assertEqual(self.client.post('/api/admin/codex/projects/other/review/approve', json={'reviewId': 'version'}).status_code, 404)
        self.forward.assert_not_called()

    def test_private_paths_unknown_fields_duplicate_queries_and_invalid_ids_are_rejected(self):
        for path in ('source', 'publication/claim', 'projects/p/source', 'http://example.org/status'):
            self.assertEqual(self.client.post('/api/admin/codex/' + path, json={}).status_code, 404)
        for body in ([], {'text': 'a', 'command': 'bad'}, {'text': ''}, {'text': 'x' * 100001}, {'text': 'x', 'effort': []}):
            self.assertEqual(self.client.post('/api/admin/codex/threads/x/turns', json=body).status_code, 400)
        for suffix in ('?projectId=a&projectId=b', '?projectId=../a', '?url=http://example.org'):
            self.assertEqual(self.client.get('/api/admin/codex/threads' + suffix).status_code, 400)
        self.forward.assert_not_called()

    def test_missing_mapping_fails_closed(self):
        with patch.object(codex.settings, 'CODEX_ACCOUNTS', {}):
            self.assertIsNone(codex_username(self.user))
            self.assertEqual(self.client.get('/api/admin/codex/projects').status_code, 403)


class UpstreamTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.token = 'test-bridge-secret-' + 'x' * 32
        self.config = [patch.object(codex.settings, 'CODEX_RUNNER_URL', 'http://runtime.internal:8796'),
                       patch.object(codex.settings, 'CODEX_DEPLOY_URL', 'http://publisher.internal:8797'),
                       patch.object(codex.settings, 'CODEX_BRIDGE_TOKEN', SecretStr(self.token))]
        for p in self.config: p.start()

    async def asyncTearDown(self):
        for p in self.config: p.stop()

    async def call(self, handler, deployment=False):
        client_type = httpx.AsyncClient
        def client(**kwargs): return client_type(transport=httpx.MockTransport(handler), **kwargs)
        with patch.object(codex.httpx, 'AsyncClient', client):
            return await codex.forward('GET', '/status', None, QueryParams(), deployment)

    async def test_token_stays_server_side_and_upstream_cannot_echo_it(self):
        def handler(request):
            self.assertEqual(request.headers['authorization'], 'Bearer ' + self.token)
            self.assertEqual(request.url.host, 'runtime.internal')
            return httpx.Response(200, json={'message': self.token})
        self.assertEqual(await self.call(handler), {'message': '[скрыто]'})

    async def test_redirect_html_malformed_oversized_and_timeout_fail_safely(self):
        for response, status in [(httpx.Response(302, headers={'location': 'http://outside/'}), 502),
                                 (httpx.Response(200, text='secret'), 502),
                                 (httpx.Response(200, json=['not an object']), 502),
                                 (httpx.Response(200, text='{', headers={'content-type': 'application/json'}), 502),
                                 (httpx.Response(200, json={'data': 'x' * (codex.MAX_RESPONSE + 1)}), 502),
                                 (httpx.Response(403, json={'secret': self.token}), 503)]:
            with self.assertRaises(HTTPException) as error:
                await self.call(lambda _, response=response: response)
            self.assertEqual(error.exception.status_code, status)
            self.assertNotIn(self.token, error.exception.detail)
        with self.assertRaises(HTTPException) as error:
            await self.call(lambda _: (_ for _ in ()).throw(httpx.ReadTimeout('timeout')))
        self.assertEqual(error.exception.status_code, 504)


if __name__ == '__main__': unittest.main()
