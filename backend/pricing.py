# Цены. Приложение получает их через /api/profile, оплата, списания и автопродление берут отсюда.
# Платежи — в рублях, баланс — в целых листиках.
# Premium за месяц, в рублях: и первая оплата, и каждое автопродление
PREMIUM_PRICE = 299
PREMIUM_PERIOD_DAYS = 30
# Срок подарка в днях → цена в рублях. Один период всегда стоит как обычный Premium.
PREMIUM_GIFT_PRICES = {PREMIUM_PERIOD_DAYS: PREMIUM_PRICE, 90: 600, 180: 1000, 360: 1800}
AUTORENEW_TERMS_VERSION = "2026-11-07"

# Покупаем целое число листиков в пределах прежних лимитов 100–50 000 ₽.
RUBLES_PER_LEAF = 3
MIN_TOPUP_LEAVES = (100 + RUBLES_PER_LEAF - 1) // RUBLES_PER_LEAF
MAX_TOPUP_LEAVES = 50_000 // RUBLES_PER_LEAF

# Без Premium функции с ИИ оплачиваются с баланса.
AI_PRICES = {
    "diary_answer": 16,
    "report": 61,
    "portrait": 96,
    "compatibility": 88,
}

# Первый тест даёт фиксированный бонус. Дальше ответы копятся между новыми тестами.
FIRST_TEST_BONUS = 17
ANSWERS_PER_LEAF = 3

# Дни подряд с новыми записями → листики. Каждая награда доступна один раз.
DIARY_STREAK_BONUSES = {3: 3, 7: 8, 14: 17, 30: 33}
STREAK_DAYS = {f"diary_streak:{days}": days for days in DIARY_STREAK_BONUSES}

# Разовые бонусы в листиках (backend/bonuses.py)
BONUSES = {
    "portrait": 17,
    "diary_answer": 17,
    "report": 17,
    "friend_invited": 50,
    "compatibility": 33,
    "install_app": 17,
    "light_theme": 17,
    **{kind: DIARY_STREAK_BONUSES[days] for kind, days in STREAK_DAYS.items()},
}


def tokens(n: int) -> str:
    """Форматирует количество листиков для показа пользователю."""
    amount = abs(n)
    mod10, mod100 = amount % 10, amount % 100
    if mod10 == 1 and mod100 != 11:
        word = "листик"
    elif 2 <= mod10 <= 4 and not 12 <= mod100 <= 14:
        word = "листика"
    else:
        word = "листиков"
    return f"{n} {word}"
