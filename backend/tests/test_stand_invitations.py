import asyncio
import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import httpx
from fastapi import FastAPI

from backend.api.routers import invitations
from deploy.testing import invitations as stand


class StandInvitations(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.user_id = -11
        self.db = MagicMock()
        self.db.get = AsyncMock(return_value=SimpleNamespace(tg_first_name="Лиза", username=None, banned=False))
        self.db.commit = AsyncMock()
        self.db.execute = AsyncMock(return_value=MagicMock())
        self.db.scalar = AsyncMock(return_value=None)
        self.db.scalars = AsyncMock(return_value=MagicMock())
        self.db.scalars.return_value.all.return_value = [-12, -11]
        self.db.flush = AsyncMock(side_effect=lambda: setattr(self.db.add.call_args.args[0], "id", 72))
        self.award = self.enterContext(patch.object(invitations, "award"))
        self.initial_role = self.enterContext(patch.object(stand, "initial_role", wraps=stand.initial_role))
        self.store = {}

        async def save(key, value, ex):
            self.assertEqual(ex, 86400)
            self.store[key] = value.encode()

        cache = AsyncMock()
        cache.set.side_effect = save
        cache.get.side_effect = self.store.get
        cache.getdel.side_effect = lambda key: self.store.pop(key, None)
        self.enterContext(patch.object(invitations, "async_redis", cache))
        app = FastAPI()
        app.include_router(stand.invitation_router())
        self.auth = {"auth_provider": "browser"}
        self.enterContext(patch.object(invitations, "limit"))
        app.dependency_overrides[invitations.validate_twa_data] = lambda: {"id": self.user_id, **self.auth}
        app.dependency_overrides[invitations.get_session] = lambda: self.db
        self.api = await self.enterAsyncContext(httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="https://test.local/api/test-friends/",
            headers={"Origin": "https://test.local", "X-ABC-CSRF": "1"},
        ))

    async def test_browser_only_and_missing_sender(self):
        token = (await self.api.post("invite")).json()
        self.user_id = -7777
        self.db.get.return_value = None
        self.assertEqual((await self.api.post("resolve", json=token)).status_code, 410)
        self.auth["auth_provider"] = "guest"
        self.assertEqual((await self.api.post("invite")).status_code, 403)

    async def test_only_stand_accounts_same_origin_and_no_arbitrary_ids(self):
        response = await self.api.post("invite", headers={"Origin": "https://other.local"})
        self.assertEqual(response.status_code, 403)
        for role in ["other", "", None]:
            self.assertEqual((await self.api.post("invite", json={"role": role})).status_code, 422)
        token = {"token": "a" * 32}
        for method in ("status", "resolve"):
            result = await self.api.post(method, json=token, headers={"Origin": "https://other.local"})
            self.assertEqual(result.status_code, 403)
        self.auth.clear()
        self.assertEqual((await self.api.post("invite")).status_code, 403)
        self.assertEqual((await self.api.post("status", json=token)).status_code, 403)
        self.auth["auth_provider"] = "browser"
        self.user_id = -12
        for extra in ({"id": -11}, {"role": "partner"}):
            response = await self.api.post("resolve", json={**token, "accept": True, **extra})
            self.assertEqual(response.status_code, 422)
        self.db.add.assert_not_called()

    async def test_preview_self_and_two_simultaneous_confirmations(self):
        invite = (await self.api.post("invite", json={"role": "partner"})).json()
        second = (await self.api.post("invite", json={"role": "friend"})).json()
        self.assertEqual((await self.api.post("resolve", json=invite)).status_code, 400)
        self.assertEqual((await self.api.post("status", json=invite)).json(), {"id": None})
        self.user_id = -12
        preview = await self.api.post("resolve", json=invite)
        self.assertEqual(preview.json(), {"first_name": "Лиза", "username": None, "role": "partner"})
        self.db.add.assert_not_called()
        accept = {**invite, "accept": True}
        attempts = await asyncio.gather(*(self.api.post("resolve", json=accept) for _ in range(2)))
        self.assertEqual(sorted(r.status_code for r in attempts), [200, 410])
        self.assertEqual(next(r.json() for r in attempts if r.status_code == 200), {"id": -11, "status": "accepted"})
        friend = self.db.add.call_args_list[0].args[0]
        self.assertEqual((friend.user_id, friend.friend_id, friend.status), (-11, -12, "accepted"))
        self.initial_role.assert_awaited_once_with(self.db, 72, "partner")
        self.db.commit.assert_awaited_once()
        self.award.assert_awaited_once_with(-11, "friend_invited")
        for self.user_id in (-12, -13):
            self.assertEqual((await self.api.post("status", json=invite)).json(), {"id": None})
        self.user_id = -11
        self.assertEqual((await self.api.post("status", json=invite)).json(), {"id": -12})
        self.assertEqual((await self.api.post("status", json=second)).json(), {"id": None})

    async def test_default_and_legacy_links_are_friendly(self):
        first = (await self.api.post("invite")).json()
        legacy = {"token": "b" * 32}
        key = "test:invite:" + legacy["token"]
        self.store[key] = b"-11"
        self.user_id = -12
        for invite in (first, legacy):
            self.assertEqual((await self.api.post("resolve", json=invite)).json()["role"], "friend")
        for raw in (b"-11:bad-role", b"99:partner", b"invalid:friend", b"-9007199254740992:partner"):
            self.store[key] = raw
            self.assertEqual((await self.api.post("resolve", json=legacy)).status_code, 410)

    async def test_incoming_request_can_be_accepted_but_not_ones_own_request(self):
        pending = SimpleNamespace(id=82, status="pending", friend_id=-11)
        self.db.scalar.return_value = pending
        self.assertEqual(await invitations.connect(self.db, -11, -12, "friend", set_role=self.initial_role), "pending")
        self.initial_role.assert_not_awaited()
        self.db.scalar.side_effect = [pending, None]
        self.assertEqual(await invitations.connect(self.db, -12, -11, "friend", set_role=self.initial_role), "accepted")
        self.initial_role.assert_awaited_once_with(self.db, 82, "friend")
        self.db.commit.assert_awaited_once()
        self.award.assert_awaited_once_with(-12, "friend_invited")

    async def test_old_shared_report_requires_approval_to_restore_access(self):
        self.db.scalar.side_effect = [None, 42]
        invite = (await self.api.post("invite", json={"role": "partner"})).json()
        self.user_id = -12
        result = await self.api.post("resolve", json={**invite, "accept": True})
        self.assertEqual(result.json(), {"status": "pending", "id": -11})
        self.user_id = -11
        self.assertEqual((await self.api.post("status", json=invite)).json(), {"id": None})
        self.initial_role.assert_not_awaited()
        request = self.db.add.call_args.args[0]
        self.assertEqual((request.user_id, request.friend_id), (-12, -11))
        self.award.assert_not_called()

    async def test_existing_pair_not_duplicated(self):
        self.db.scalar.side_effect = [SimpleNamespace(status="accepted", id=17), "partner"]
        self.assertEqual(await invitations.connect(self.db, -11, -12, "friend", set_role=self.initial_role), "accepted")
        self.initial_role.assert_awaited_once_with(self.db, 17, "friend")
        self.db.execute.assert_not_awaited()
        self.db.add.assert_not_called()
        self.award.assert_not_called()

    async def test_report_type_without_invented_aliases(self):
        self.db.execute.return_value.all.return_value = [(-12, -11, "partner"), (-11, -13, "friendly")]
        data = {"friends": [{"id": -12, "friendship_id": 1}, {"id": -13, "friendship_id": 2}], "invite_link": "skip"}
        with patch.object(invitations, "get_friends", return_value=data):
            result = await self.api.get("https://test.local/api/test-friends")
        self.assertEqual(result.json(), {
            "friends": [
                {"id": -12, "friendship_id": 1, "report_type": "partner", "report_side": 2, "talks": []},
                {"id": -13, "friendship_id": 2, "report_type": "friendly", "report_side": 1, "talks": []},
            ],
        })

    async def test_link_carries_only_selected_editorial_question(self):
        card = {"topic": "care", "depth": 2}
        for invalid in [dict(card, depth=3), dict(card, depth=True), dict(card, topic="personal"),
                        dict(card, draft="private")]:
            response = await self.api.post("invite", json={"role": "friend", "card": invalid})
            self.assertEqual(response.status_code, 422)
        link = (await self.api.post("invite", json={"role": "friend", "card": card})).json()
        self.assertEqual(list(link), ["token"])
        self.user_id = -12
        preview = await self.api.post("resolve", json=link)
        self.assertEqual(preview.json()["card"], card)
        self.db.add.assert_not_called()
        with patch.object(stand.talks, "offer") as offer:
            accepted = await self.api.post("resolve", json={**link, "accept": True})
            self.assertEqual(accepted.json(), {"id": -11, "status": "accepted", "card": card})
            offer.assert_awaited_once_with(self.db, 72, -11, invitations.talks.Card(**card))
