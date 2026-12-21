# Цены. Приложение получает их через /api/profile, оплата, списания и автопродление берут отсюда.
# Платежи — в рублях, баланс — в токенах
# Premium за месяц, в рублях: и первая оплата, и каждое автопродление
PREMIUM_PRICE = 299
PREMIUM_PERIOD_DAYS = 30
AUTORENEW_TERMS_VERSION = "2026-11-07"

# Сколько токенов начисляется на баланс за рубль пополнения
TOKENS_PER_RUBLE = 10

# Без Premium функции с ИИ оплачиваются с баланса: столько токенов стоит одно использование
AI_PRICES = {
    "diary_answer": 470,
    "report": 1830,
    "portrait": 2870,
    "compatibility": 2630,
}

# Пополнение, в рублях
MIN_TOPUP = 100
MAX_TOPUP = 50000

# За самый первый тест начисляется только фиксированная сумма.
FIRST_TEST_BONUS = 500
# Каждый следующий новый тест оплачивается за завершение и за вопросы.
TEST_COMPLETION_BONUS = 0
TEST_QUESTION_BONUS = 10

# Дни подряд с новыми записями → листики. Каждая награда доступна один раз.
DIARY_STREAK_BONUSES = {3: 100, 7: 250, 14: 500, 30: 1000}
STREAK_DAYS = {f"diary_streak:{days}": days for days in DIARY_STREAK_BONUSES}

# Разовые бонусы, в токенах (backend/bonuses.py)
BONUSES = {
    "portrait": 500,
    "diary_answer": 500,
    "report": 500,
    "friend_invited": 1500,
    "compatibility": 1000,
    "install_app": 500,
    "light_theme": 500,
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
