import hmac

from sqlalchemy import select, or_, and_
from sqlalchemy.ext.asyncio import AsyncSession

from backend.bonuses import award
from backend.database.models import CompatibilityReport, ContentLog, Friendship, User
from settings import settings
from backend.password_auth import BROWSER_USER_ID

FRIEND_INVITE_PREFIX = "friend_"


def _signed_payload(user_id: int) -> str:
    payload = f"{FRIEND_INVITE_PREFIX}{user_id}"
    signature = hmac.digest(settings.BOT_TOKEN.encode(), payload.encode(), "sha256")[:16].hex()
    return f"{payload}_{signature}"


def friend_invite_link(bot_link: str, user_id: int) -> str:
    return f"{bot_link}?start={_signed_payload(user_id)}"


def inviter_from_payload(payload: str | None) -> int | None:
    """id пригласившего из параметра ссылки-приглашения friend_<id>"""
    if not payload or not payload.startswith(FRIEND_INVITE_PREFIX):
        return None
    rest, separator, _ = payload[len(FRIEND_INVITE_PREFIX):].partition("_")
    if rest != str(BROWSER_USER_ID) and not (rest.isascii() and rest.isdecimal() and len(rest) <= 19):
        return None
    if separator and not hmac.compare_digest(payload.encode(), _signed_payload(int(rest)).encode()):
        return None
    if rest == str(BROWSER_USER_ID):
        return BROWSER_USER_ID
    user_id = int(rest)
    return user_id if 0 < user_id < 2**63 else None


async def befriend(session: AsyncSession, user_id: int, inviter_id: int, payload: str) -> bool:
    """Only a signed invitation can establish a new friendship without a separate confirmation."""
    if user_id == inviter_id or inviter_from_payload(payload) != inviter_id:
        return False
    accounts = (await session.execute(
        select(User.id).where(User.id.in_((user_id, inviter_id)), User.banned.is_not(True))
        .order_by(User.id).with_for_update(key_share=True)
    )).scalars().all()
    if len(accounts) != 2:
        return False

    def pair(model):
        return or_(and_(model.user_id == user_id, model.friend_id == inviter_id),
                   and_(model.user_id == inviter_id, model.friend_id == user_id))

    existing = await session.scalar(select(Friendship.id).where(pair(Friendship)).with_for_update())
    if existing is not None:
        return False
    # Old links contain only an ID. Restoring access to a shared report also requires approval.
    if payload != _signed_payload(inviter_id) or await session.scalar(
        select(CompatibilityReport.id).where(pair(CompatibilityReport)).limit(1)
    ):
        session.add(Friendship(user_id=user_id, friend_id=inviter_id, status="pending"))
        await session.commit()
        return False
    session.add(Friendship(user_id=inviter_id, friend_id=user_id, status="accepted"))
    session.add(ContentLog(user_id=inviter_id, kind="friendship"))
    await session.commit()
    await award(inviter_id, "friend_invited")
    return True
