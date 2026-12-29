import asyncio
import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import httpx
from fastapi import FastAPI

from deploy.testing import invitations


class StandInvitations(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.user_id = -11
        self.db = MagicMock()
        self.db.get = AsyncMock(return_value=SimpleNamespace(tg_first_name="Лиза", username=None, banned=False))
        self.db.commit = AsyncMock()
        self.db.scalar = AsyncMock(return_value=None)
        self.db.scalars = AsyncMock(return_value=MagicMock())
        self.db.scalars.return_value.all.return_value = [-12, -11]
        self.award = self.enterContext(patch.object(invitations, "award"))
        store = {}

        async def save(key, value, ex):
            self.assertEqual(ex, 86400)
            store[key] = value.encode()

        cache = AsyncMock()
        cache.set.side_effect = save
        cache.get.side_effect = store.get
        cache.getdel.side_effect = lambda key: store.pop(key, None)
        self.enterContext(patch.object(invitations, "async_redis", cache))
        app = FastAPI()
        app.include_router(invitations.invitation_router([-11, -12]))
        app.dependency_overrides[invitations.validate_twa_data] = lambda: {"id": self.user_id}
        app.dependency_overrides[invitations.get_session] = lambda: self.db
        self.api = await self.enterAsyncContext(httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="https://test.local/api/test-friends/",
            headers={"Origin": "https://test.local", "X-ABC-CSRF": "1"},
        ))

    async def test_only_stand_accounts_same_origin_and_no_arbitrary_ids(self):
        response = await self.api.post("invite", headers={"Origin": "https://other.local"})
        self.assertEqual(response.status_code, 403)
        self.user_id = -72
        self.assertEqual((await self.api.post("invite")).status_code, 403)
        self.user_id = -12
        response = await self.api.post("resolve", json={"token": "a" * 32, "accept": True, "id": -11})
        self.assertEqual(response.status_code, 422)
        self.db.add.assert_not_called()

    async def test_preview_self_and_two_simultaneous_confirmations(self):
        invite = (await self.api.post("invite")).json()
        self.assertEqual((await self.api.post("resolve", json=invite)).status_code, 400)
        self.user_id = -12
        preview = await self.api.post("resolve", json=invite)
        self.assertEqual(preview.json(), {"first_name": "Лиза", "username": "azbuka_01"})
        self.db.add.assert_not_called()
        accept = {**invite, "accept": True}
        attempts = await asyncio.gather(*(self.api.post("resolve", json=accept) for _ in range(2)))
        self.assertEqual(sorted(r.status_code for r in attempts), [200, 410])
        friend = self.db.add.call_args_list[0].args[0]
        self.assertEqual((friend.user_id, friend.friend_id, friend.status), (-11, -12, "accepted"))
        self.db.commit.assert_awaited_once()
        self.award.assert_awaited_once_with(-11, "friend_invited")

    async def test_old_shared_report_requires_approval_to_restore_access(self):
        self.db.scalar.side_effect = [None, 42]
        result = await invitations.connect(self.db, -11, -12)
        self.assertEqual(result, "pending")
        request = self.db.add.call_args.args[0]
        self.assertEqual((request.user_id, request.friend_id), (-12, -11))
        self.award.assert_not_called()

    async def test_existing_pair_not_duplicated(self):
        self.db.scalar.return_value = SimpleNamespace(status="accepted")
        self.assertEqual(await invitations.connect(self.db, -11, -12), "accepted")
        self.db.add.assert_not_called()
        self.award.assert_not_called()
