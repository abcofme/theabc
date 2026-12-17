from typing import Callable, Awaitable, Dict, Any

from aiogram import BaseMiddleware
from aiogram.enums import ChatType
from aiogram.types import TelegramObject, Update
from aiogram.types import User as TelegramUser

from backend.database.models import User
from backend.database.patterns.dao import DataAccessObject


class UserMiddleware(BaseMiddleware):
    async def __call__(
            self,
            handler: Callable[[TelegramObject, Dict[str, Any]], Awaitable[Any]],
            event: Update,
            data: Dict[str, Any],
    ) -> Any:
        dao: DataAccessObject = data["dao"]
        tg_user: TelegramUser = data["event_from_user"]
        # Учитываем и /start со ссылкой для входа. Прямой вход в Mini App,
        # разрешение боту писать и сообщения в группах не означают начало чата.
        chat = data.get("event_chat")
        private_chat = (
            chat is not None and chat.type == ChatType.PRIVATE and chat.id == tg_user.id
            and not tg_user.is_bot
            and (event.callback_query is not None or (
                event.message is not None and event.message.write_access_allowed is None
            ))
        )
        user = await dao.get_object(User, tg_user.id)
        if user is None:
            new_user = User(
                id=tg_user.id,  # NOQA
                has_started_bot=private_chat,
                tg_first_name=tg_user.first_name,  # NOQA
                tg_last_name=tg_user.last_name or None,  # NOQA
                username=tg_user.username or None  # NOQA
            )
            await dao.add_object(new_user, autoincrement=False)  # NOQA
            user = await dao.get_object(User, tg_user.id)
        changes = {}
        if private_chat and not user.has_started_bot:
            changes["has_started_bot"] = True
        if user.username != tg_user.username or user.tg_first_name != tg_user.first_name:
            changes.update(
                tg_first_name=tg_user.first_name,
                tg_last_name=tg_user.last_name or None,
                username=tg_user.username or None,
            )
        if changes:
            await dao.update_object(User, user.id, changes)
            user = await dao.refresh(user)

        data["user"] = user
        return await handler(event, data)
