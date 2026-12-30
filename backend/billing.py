from datetime import datetime, timedelta

from fastapi import HTTPException
from loguru import logger
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from settings import settings
from backend.database import async_session
from backend.database.models import Payment, PremiumGift, TokenMovement, User
from backend.integrations.payment.yoo import PaymentInfo
from backend.pricing import AI_PRICES, PREMIUM_PERIOD_DAYS, RUBLES_PER_LEAF, tokens

from backend.referrals import accrue_commission
from backend.token_usage import credit_tokens

# Отказы, после которых сохранённым способом больше не списать: автопродление выключаем
FINAL_CANCEL_REASONS = {"permission_revoked", "card_expired"}
INTRO_DURATION = timedelta(days=21)


def has_free_access(user, now: datetime | None = None) -> bool:
    return bool(settings.INTRO_FREE_ACCESS and user and user.free_access_until
                and user.free_access_until > (now or datetime.utcnow()))


def is_premium(user) -> bool:
    return bool(user and user.premium_until and user.premium_until > datetime.utcnow())


def can_use(user, feature: str) -> bool:
    """В бесплатный период и с Premium баланс не требуется."""
    return has_free_access(user) or is_premium(user) or bool(user and (user.balance or 0) >= AI_PRICES[feature])


async def charge(session: AsyncSession, user_id: int, feature: str) -> int | None:
    """Возвращает ID списания или None, если списание не требуется."""
    user = await session.get(User, user_id)
    if not user:
        raise HTTPException(status_code=403, detail="User not found")
    if has_free_access(user) or is_premium(user):
        return None
    # Вкладка могла уснуть на границе срока. Запрос с бесплатного экрана
    # никогда не превращаем в платный, даже если на балансе хватает листиков.
    if session.info.get("expect_free") or (settings.INTRO_FREE_ACCESS and not user.free_access_until):
        raise HTTPException(409, "Условия доступа изменились. Обнови страницу перед повторной попыткой.")
    price = AI_PRICES[feature]
    result = await session.execute(
        update(User).where(User.id == user_id, User.balance >= price).values(balance=User.balance - price)
    )
    if not result.rowcount:
        raise HTTPException(
            status_code=402,
            detail=f"Недостаточно листиков на балансе. Нужно {tokens(price)}. " + (
                "Пополните баланс или оформите Premium." if settings.yookassa_configured
                else "Получить листики можно за тесты и бонусы."
            ),
        )
    movement = TokenMovement(user_id=user_id, kind="spend", feature=feature, amount=price)
    session.add(movement)
    await session.flush()
    await session.commit()
    return movement.id


async def refund_charge(session: AsyncSession, user_id: int, charge_id: int | None):
    if charge_id is None:
        return
    amount = await session.scalar(update(TokenMovement).where(
        TokenMovement.id == charge_id, TokenMovement.user_id == user_id,
        TokenMovement.kind == "spend", TokenMovement.completed_at.is_(None), TokenMovement.refunded_at.is_(None),
    ).values(refunded_at=datetime.utcnow()).returning(TokenMovement.amount))
    if amount is not None:
        await session.execute(update(User).where(User.id == user_id).values(balance=User.balance + amount))


async def refund(user_id: int, charge_id: int | None):
    if charge_id is None:
        return
    async with async_session() as session:
        await refund_charge(session, user_id, charge_id)
        await session.commit()


async def reconcile_ai_charges(session: AsyncSession, now: datetime) -> int:
    # Provider calls are limited to three minutes. A killed worker cannot run its refund handler.
    pending = (await session.execute(
        select(TokenMovement.user_id, TokenMovement.id).where(
            TokenMovement.kind == "spend", TokenMovement.feature.in_(AI_PRICES),
            TokenMovement.completed_at.is_(None), TokenMovement.refunded_at.is_(None),
            TokenMovement.created_at < now - timedelta(minutes=15),
        ).order_by(TokenMovement.user_id, TokenMovement.id).limit(100).with_for_update(skip_locked=True)
    )).all()
    for user_id, charge_id in pending:
        await refund_charge(session, user_id, charge_id)
    await session.commit()
    return len(pending)


async def top_up(session: AsyncSession, user_id: int, leaves: int):
    """Зачисляет количество листиков, зафиксированное в оплаченном заказе."""
    await session.execute(update(User).where(User.id == user_id).values(balance=User.balance + leaves))
    credit_tokens(session, user_id, leaves, "topup")


def disable_autorenew(user: User):
    user.yookassa_payment_method_id = None
    user.autorenew_consent_payment_id = None
    user.autorenew_disabled_at = datetime.utcnow()


def add_premium_days(user: User, days: int, now: datetime):
    # Подарок или подтверждение ранее созданного заказа не съедают бесплатные дни.
    start = user.free_access_until if has_free_access(user, now) else now
    user.premium_until = max(user.premium_until or now, start) + timedelta(days=days)


async def _extend_premium(session: AsyncSession, user: User, payment: Payment, info: PaymentInfo):
    add_premium_days(user, payment.premium_period_days or PREMIUM_PERIOD_DAYS, datetime.utcnow())
    if not payment.autorenew_consent_at or not info.payment_method_id:
        return
    if user.autorenew_disabled_at and payment.autorenew_consent_at <= user.autorenew_disabled_at:
        return
    if user.autorenew_consent_payment_id:
        previous = await session.get(Payment, user.autorenew_consent_payment_id)
        if previous and previous.autorenew_consent_at and previous.autorenew_consent_at >= payment.autorenew_consent_at:
            return
    user.yookassa_payment_method_id = info.payment_method_id
    user.autorenew_consent_payment_id = payment.id
    payment.autorenew_method_label = info.payment_method_label


async def settle_payment(session: AsyncSession, payment: Payment, info: PaymentInfo):
    """Оплата подтверждена ЮKassa: продлевает Premium, выпускает подарок или пополняет баланс.
    Подтверждение приходит тремя путями — вебхук, проверка статуса из приложения, автопродление, —
    поэтому платёж сначала помечается оплаченным условным UPDATE: зачислит только первый"""
    if (
        info.status != "succeeded"
        or info.currency != "RUB"
        or not info.amount.is_finite()
        or info.amount <= 0
        or info.amount != info.amount.to_integral_value()
        or (payment.amount is not None and info.amount != payment.amount)
        or (payment.renewal_key is not None and info.renewal_key != payment.renewal_key)
    ):
        logger.error(f"YooKassa payment {payment.uuid} does not match the stored order")
        raise HTTPException(status_code=502, detail="Не удалось подтвердить параметры платежа.")
    rubles = int(info.amount)
    # Одинаковый порядок блокировок у продления, вебхука и отключения.
    user = await session.get(User, payment.user_id, with_for_update={"key_share": True}, populate_existing=True)
    paid_at = info.captured_at or datetime.utcnow()
    claimed = await session.execute(
        update(Payment).where(Payment.id == payment.id, Payment.success.is_(False)).values(success=True, paid_at=paid_at, amount=rubles)
    )
    if claimed.rowcount == 0:
        return
    if not user:
        await session.commit()
        return
    if payment.is_premium_gift:
        session.add(PremiumGift(payment_id=payment.id, created_at=paid_at))
    elif payment.is_premium_subscription:
        await _extend_premium(session, user, payment, info)
    elif payment.is_topup:
        # У старого заказа без сохранённой суммы она известна только после ответа ЮKassa.
        if payment.topup_leaves is None:
            payment.topup_leaves = (rubles + RUBLES_PER_LEAF - 1) // RUBLES_PER_LEAF
        await top_up(session, user.id, payment.topup_leaves)
    else:
        # Платежи за бывший блок «Профориентация», начатые до его отмены
        user.has_career_access = True
    await accrue_commission(session, payment, rubles, paid_at)
    await session.commit()

    from backend.telegram.notify import notify
    if payment.is_premium_gift:
        await notify(user.id, f"<b>Подарок готов</b>\n\nPremium на {payment.premium_period_days} дней. "
                              "Отправь одноразовую ссылку получателю в личном сообщении.",
                     "page=gifts", "Открыть подарок")
    elif payment.is_premium_subscription:
        until = user.premium_until.strftime("%d.%m.%Y")
        title = "Подписка Premium продлена" if payment.is_recurring else "Premium подключён"
        await notify(user.id, f"<b>{title}</b>\n\n"
                              f"Все возможности «Азбуки Я» доступны без ограничений до <b>{until}</b>.",
                     "page=billing", "Открыть подписку")
    elif payment.is_topup:
        await session.refresh(user)
        await notify(user.id, "<b>Баланс пополнен</b>\n\n"
                              f"Зачислено — <b>{tokens(payment.topup_leaves)}</b>\n"
                              f"На балансе — <b>{tokens(user.balance)}</b>",
                     "page=billing", "Открыть баланс")


async def handle_canceled_payment(session: AsyncSession, payment: Payment, info: PaymentInfo):
    """Неудачное автопродление: сообщаем пользователю, а если способ оплаты больше не работает — забываем его"""
    if not (payment.is_premium_subscription and payment.is_recurring and payment.renewal_key == info.renewal_key):
        return
    user = await session.get(User, payment.user_id, with_for_update=True, populate_existing=True)
    if not user:
        return
    await session.refresh(payment)
    if payment.success or payment.renewal_canceled_at:
        return
    payment.renewal_canceled_at = datetime.utcnow()
    current = (
        user.yookassa_payment_method_id
        and user.yookassa_payment_method_id == payment.renewal_method_id
        and user.premium_until == payment.renewal_due_at
    )
    final = info.cancel_reason in FINAL_CANCEL_REASONS
    if current and final:
        disable_autorenew(user)
    await session.commit()
    if not current:
        return

    from backend.telegram.notify import notify
    hint = ("Автопродление выключено: сохранённым способом больше не оплатить. Оформи Premium заново, "
            "когда будет удобно." if final else "Если хочешь оплатить вручную, сначала отключи автопродление в разделе подписки.")
    await notify(user.id, f"<b>Не удалось продлить Premium</b>\n\n{hint}", "page=billing", "Открыть подписку")
