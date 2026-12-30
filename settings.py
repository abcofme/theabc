from dotenv import load_dotenv
from pydantic import BaseModel, Field, PositiveInt, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

# Явная загрузка файла .env
load_dotenv()


class ContactDestination(BaseModel):
    chat_id: int
    message_thread_id: int | None = None


class Settings(BaseSettings):
    # extra='ignore': устаревшие переменные в .env (например, прежние TIMEWEB_AI_REPORTS_*) не роняют запуск
    model_config = SettingsConfigDict(env_file='.env', extra='ignore')

    DEBUG: bool = False
    BOT_TOKEN: str
    WEB_APP_URL: str
    # Конечный адрес без смены origin: редиректы ломают мост Telegram iOS.
    TELEGRAM_WEB_APP_URL: str = ""
    ACCOUNT_ID: str = ""
    SECRET_KEY: str = ""
    BOT_LINK: str
    # По умолчанию ЮKassa возвращает в раздел оплаты на сайте.
    PAYMENT_RETURN_URL: str | None = None
    YOOKASSA_AUTORENEW: bool = False
    INTRO_FREE_ACCESS: bool = False
    REQUESTS_CHAT_ID: int
    SUPPORT_CHAT_ID: int
    CONTACT_DESTINATIONS: dict[str, ContactDestination] = Field(default_factory=dict)
    REFERRAL_WITHDRAWAL_ADMIN_ID: PositiveInt | None = None
    REFERRAL_PAYOUT_CARD_KEY: SecretStr | None = None

    # Отдельный браузерный аккаунт; без настройки вход по паролю отключён.
    BROWSER_LOGIN_NAME: str = ""
    BROWSER_PASSWORD_HASH: str = ""

    # Серверный мост к общему Codex. Учётные записи закреплены по Telegram ID.
    CODEX_ACCOUNTS: dict[str, PositiveInt] = Field(default_factory=dict)
    CODEX_RUNNER_URL: str = ""
    CODEX_DEPLOY_URL: str = ""
    CODEX_BRIDGE_TOKEN: SecretStr | None = None

    POSTGRES_DB: str
    POSTGRES_HOST: str
    POSTGRES_PORT: str
    POSTGRES_USER: str
    POSTGRES_PASSWORD: str

    REDIS_DB: int = Field(default=0, ge=0)
    REDIS_HOST: str = "redis"
    REDIS_PORT: int = 6379
    REDIS_PASSWORD: str | None = None

    # Агент Timeweb Cloud AI для всех функций с ИИ (см. ai_endpoint в backend/api/main.py)
    TIMEWEB_AI_URL: str | None = None
    TIMEWEB_AI_TOKEN: str | None = None

    # Распознавание речи для диктовки в дневнике (сервис stt в docker-compose.yml)
    STT_URL: str = "http://stt:8000"

    # Ретранслятор Bot API: из российского ДЦ api.telegram.org недоступен
    TELEGRAM_API_URL: str | None = None
    TELEGRAM_API_CA_FILE: str | None = None

    @property
    def yookassa_configured(self) -> bool:
        return bool(self.ACCOUNT_ID and self.SECRET_KEY)

    @property
    def telegram_web_app_url(self) -> str:
        return self.TELEGRAM_WEB_APP_URL or self.WEB_APP_URL

    @property
    def url(self) -> str:
        from sqlalchemy import URL

        return URL.create(
            "postgresql+asyncpg", username=self.POSTGRES_USER, password=self.POSTGRES_PASSWORD,
            host=self.POSTGRES_HOST, port=int(self.POSTGRES_PORT), database=self.POSTGRES_DB,
        ).render_as_string(hide_password=False)


settings = Settings()
