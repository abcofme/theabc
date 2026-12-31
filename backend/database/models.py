from datetime import datetime, date
from secrets import token_urlsafe
from typing import List, Optional
from uuid import UUID, uuid4

from sqlalchemy import (
    String, BigInteger, DateTime, func, Date, JSON, Column, SmallInteger, Table, Uuid,
    Boolean, Text, ForeignKey, Integer, UniqueConstraint, Float, CheckConstraint, Index,
)
from sqlalchemy.dialects.postgresql import ARRAY, JSONB
from sqlalchemy.orm import Mapped, relationship
from sqlalchemy.orm import mapped_column

from backend.database.base import Base


class BaseModel(Base):
    __abstract__ = True

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=func.now(), onupdate=func.now())


class User(BaseModel):
    __tablename__ = "users"

    tg_first_name: Mapped[str] = mapped_column(String(64), nullable=True)
    tg_last_name: Mapped[str] = mapped_column(String(64), nullable=True)
    username: Mapped[str] = mapped_column(String(32), nullable=True)
    photo_url: Mapped[str] = mapped_column(Text(), nullable=True)
    has_started_bot: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false", nullable=False)
    has_opened_app: Mapped[bool] = mapped_column(Boolean, default=False)
    registration_date: Mapped[date] = mapped_column(Date(), nullable=True)
    invited_id: Mapped[str] = mapped_column(String(64), nullable=True)
    discount_pct: Mapped[int] = mapped_column(Integer(), nullable=True, default=0)

    # Листики на функции с ИИ для тех, у кого нет Premium.
    balance: Mapped[int] = mapped_column(Integer(), default=0, server_default="0", nullable=False)
    balance_before_exchange: Mapped[Optional[int]] = mapped_column(Integer)
    test_answer_remainder: Mapped[int] = mapped_column(Integer, default=0, server_default="0", nullable=False)
    # Пол для анализа совместимости: спрашиваем один раз
    gender: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    diary_reminders: Mapped[bool] = mapped_column(Boolean, default=True, server_default="true", nullable=False)

    admin: Mapped[bool] = mapped_column(Boolean, nullable=True, default=False)
    banned: Mapped[bool] = mapped_column(Boolean, nullable=True, default=False)
    
    first_opened_at: Mapped[datetime] = mapped_column(DateTime, nullable=True)
    # Персональный срок с первого входа. Истёкшую дату не очищаем.
    free_access_until: Mapped[Optional[datetime]] = mapped_column(DateTime)
    premium_until: Mapped[datetime] = mapped_column(DateTime, nullable=True)
    yookassa_payment_method_id: Mapped[str] = mapped_column(String(100), nullable=True)
    autorenew_consent_payment_id: Mapped[Optional[int]] = mapped_column(BigInteger)
    autorenew_disabled_at: Mapped[Optional[datetime]] = mapped_column(DateTime)
    autorenew_reminded_for: Mapped[Optional[datetime]] = mapped_column(DateTime)
    autorenew_reminded_at: Mapped[Optional[datetime]] = mapped_column(DateTime)
    has_career_access: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")

    tracking_link_id: Mapped[Optional[int]] = mapped_column(ForeignKey("tracking_links.id", ondelete="SET NULL"), nullable=True)
    tracking_link: Mapped[Optional["TrackingLink"]] = relationship("TrackingLink", foreign_keys=[tracking_link_id])

    progresses: Mapped[List["Progress"]] = relationship(
        "Progress", back_populates="user",
        # lazy="selectin"
    )

    payments: Mapped[List["Payment"]] = relationship(
        "Payment", back_populates="user",
        # lazy="selectin"
    )


class Category(BaseModel):
    __tablename__ = "categories"

    name: Mapped[str] = mapped_column(String(100), nullable=False)
    price: Mapped[int] = mapped_column(BigInteger(), nullable=False)
    description: Mapped[str] = mapped_column(Text(), nullable=False)

    tests: Mapped[List["Test"]] = relationship(
        "Test", back_populates="category",
        cascade='all, delete-orphan'
        # lazy="selectin"
    )

    payments: Mapped[List["Payment"]] = relationship(
        "Payment", back_populates="category",
        # lazy="selectin"
    )


class Test(BaseModel):
    __tablename__ = "tests"

    name: Mapped[str] = mapped_column(String(100), nullable=False)
    description: Mapped[str] = mapped_column(Text(), nullable=True)
    free: Mapped[bool] = mapped_column(Boolean(), default=False)

    order_number: Mapped[int] = mapped_column(Integer(), nullable=True)

    hardcode_test: Mapped[str] = mapped_column(Text(), nullable=True)

    category_id: Mapped[int] = mapped_column(ForeignKey("categories.id", ondelete='CASCADE'))
    category: Mapped["Category"] = relationship(
        "Category", back_populates="tests",
        # lazy="joined"
    )

    questions: Mapped[List["Question"]] = relationship(
        "Question", back_populates="test",
        cascade='all, delete-orphan',
        order_by="Question.id"
        # lazy="selectin"
    )

    progresses: Mapped[List["Progress"]] = relationship(
        "Progress", back_populates="test",
        # lazy="selectin"
    )

    results: Mapped[List["Result"]] = relationship(
        "Result", back_populates="test", order_by="Result.id",
        # lazy="selectin"
    )


class Question(BaseModel):
    __tablename__ = "questions"

    test_id: Mapped[int] = mapped_column(ForeignKey("tests.id", ondelete='CASCADE'))
    test: Mapped["Test"] = relationship(
        "Test", back_populates="questions",
        cascade='delete'
        # lazy="joined"
    )

    name: Mapped[str] = mapped_column(Text(), nullable=False)

    answers: Mapped[List["Answer"]] = relationship(
        "Answer", back_populates="question", order_by="Answer.id",
        cascade='all, delete-orphan'
        # lazy="selectin"
    )


class Answer(BaseModel):
    __tablename__ = "answers"

    question_id: Mapped[int] = mapped_column(ForeignKey("questions.id", ondelete='CASCADE'))
    question: Mapped["Question"] = relationship(
        "Question", back_populates="answers",
        # lazy="joined"
    )

    name: Mapped[str] = mapped_column(Text(), nullable=False)
    value: Mapped[int] = mapped_column(Integer(), nullable=False)

    hardcode_value: Mapped[int] = mapped_column(Integer(), nullable=True)


class Progress(BaseModel):
    __tablename__ = "progresses"

    test_id: Mapped[int] = mapped_column(ForeignKey("tests.id"))
    test: Mapped["Test"] = relationship(
        "Test", back_populates="progresses",
        # lazy="joined"
    )

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    user: Mapped["User"] = relationship(
        "User", back_populates="progresses",
        # lazy="joined"
    )

    value: Mapped[int] = mapped_column(Integer(), nullable=True)

    hardcode_value: Mapped[str] = mapped_column(Text(), nullable=True)

class ProgressLog(BaseModel):
    __tablename__ = "progress_logs"
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    test_id: Mapped[int] = mapped_column(ForeignKey("tests.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class Result(BaseModel):
    __tablename__ = "results"

    test_id: Mapped[int] = mapped_column(ForeignKey("tests.id"))
    test: Mapped["Test"] = relationship(
        "Test", back_populates="results",
        # lazy="joined"
    )

    range_from: Mapped[int] = mapped_column(Integer(), default=0)  # Inclusive
    range_to: Mapped[int] = mapped_column(Integer(), nullable=True)  # Inclusive, NULL means no upper bound

    name: Mapped[str] = mapped_column(Text(), nullable=True)


class Payment(BaseModel):
    __tablename__ = "payments"

    success: Mapped[bool] = mapped_column(Boolean, default=False)
    url: Mapped[str] = mapped_column(Text(), nullable=True)
    uuid: Mapped[str] = mapped_column(Text(), nullable=True)
    
    is_premium_subscription: Mapped[bool] = mapped_column(Boolean, default=False)
    is_premium_gift: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    is_recurring: Mapped[bool] = mapped_column(Boolean, default=False)
    # В заказе фиксируем и сумму в рублях, и количество листиков на момент покупки.
    is_topup: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false", nullable=False)
    amount: Mapped[Optional[int]] = mapped_column(Integer(), nullable=True)
    topup_leaves: Mapped[Optional[int]] = mapped_column(Integer)
    paid_at: Mapped[Optional[datetime]] = mapped_column(DateTime)
    autorenew_consent_at: Mapped[Optional[datetime]] = mapped_column(DateTime)
    autorenew_terms_version: Mapped[Optional[str]] = mapped_column(String(32))
    autorenew_method_label: Mapped[Optional[str]] = mapped_column(String(100))
    premium_period_days: Mapped[Optional[int]] = mapped_column(Integer)
    renewal_due_at: Mapped[Optional[datetime]] = mapped_column(DateTime)
    renewal_key: Mapped[Optional[str]] = mapped_column(String(36), unique=True)
    renewal_method_id: Mapped[Optional[str]] = mapped_column(String(100))
    renewal_started_at: Mapped[Optional[datetime]] = mapped_column(DateTime)
    renewal_canceled_at: Mapped[Optional[datetime]] = mapped_column(DateTime)

    category_id: Mapped[Optional[int]] = mapped_column(ForeignKey("categories.id"))
    category: Mapped[Optional["Category"]] = relationship(
        "Category", back_populates="payments",
        # lazy="joined"
    )

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    user: Mapped["User"] = relationship(
        "User", back_populates="payments",
        # lazy="joined"
    )


class PremiumGift(BaseModel):
    """Ссылка появляется только после подтверждения платежа."""
    __tablename__ = "premium_gifts"

    payment_id: Mapped[int] = mapped_column(ForeignKey("payments.id"), unique=True)
    code: Mapped[str] = mapped_column(String(32), default=lambda: token_urlsafe(24), unique=True)
    claimed_by: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id"))
    claimed_at: Mapped[Optional[datetime]] = mapped_column(DateTime)


class AdminGift(BaseModel):
    """Бесплатный сертификат. Не создаёт платёж и не участвует в отчётах о продажах."""
    __tablename__ = "admin_gifts"
    __table_args__ = (
        Index("admin_gifts_history", "sender_id", "id"),
        CheckConstraint("days IN (30, 90, 180, 360)", name="admin_gifts_days"),
    )

    grant_id: Mapped[UUID] = mapped_column(Uuid, unique=True)
    sender_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    recipient_id: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id"))
    code: Mapped[str] = mapped_column(String(32), default=lambda: token_urlsafe(24), unique=True)
    days: Mapped[int] = mapped_column(Integer)
    style: Mapped[str] = mapped_column(String(16))
    to_name: Mapped[str] = mapped_column(String(20))
    from_name: Mapped[str] = mapped_column(String(20))
    sending_at: Mapped[Optional[datetime]] = mapped_column(DateTime)
    sent_at: Mapped[Optional[datetime]] = mapped_column(DateTime)
    claimed_by: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id"))
    claimed_at: Mapped[Optional[datetime]] = mapped_column(DateTime)


class Mailing(BaseModel):
    __tablename__ = "mailings"

    chat_id: Mapped[str] = mapped_column(String(20))
    message_ids: Mapped[list[str]] = mapped_column(ARRAY(String), default=[])

    was_notified: Mapped[bool] = mapped_column(Boolean(), default=False, nullable=False)
    was_stopped: Mapped[bool] = mapped_column(Boolean(), default=False, nullable=True)
    was_deleted: Mapped[bool] = mapped_column(Boolean(), default=False, nullable=True)

    scheduled_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    completed_at: Mapped[datetime] = mapped_column(DateTime, nullable=True)

    sent: Mapped[list] = mapped_column(JSONB(), default=[])

    user_id: Mapped[int] = mapped_column(BigInteger(), nullable=True)


class AppMailing(Base):
    __tablename__ = "app_mailings"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    created_by: Mapped[int] = mapped_column(BigInteger)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    text: Mapped[str] = mapped_column(Text)


class AppMailingRecipient(Base):
    __tablename__ = "app_mailing_recipients"

    mailing_id: Mapped[str] = mapped_column(ForeignKey("app_mailings.id", ondelete="CASCADE"), primary_key=True)
    user_id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    status: Mapped[str] = mapped_column(String(12), server_default="pending", index=True)
    started_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))


def diary_chat_table(name, metadata):
    """На полигоне та же структура хранится в прежней таблице гостевых разговоров."""
    return Table(
        name, metadata,
        Column("id", BigInteger, primary_key=True),
        Column("owner", BigInteger, ForeignKey(User.id, ondelete="CASCADE"), nullable=False),
        Column("message_id", Uuid, nullable=False),
        Column("words", Text, nullable=False),
        Column("reply", Text, nullable=False),
        Column("sent", BigInteger, nullable=False),
        Column("received", BigInteger, nullable=False),
        UniqueConstraint("owner", "message_id"),
        Index(f"{name}_page", "owner", "id"),
    )


diary_chat = diary_chat_table("diary_chat", Base.metadata)


class DiaryEntry(BaseModel):
    __tablename__ = "diary_entries"

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    user: Mapped["User"] = relationship("User")

    date: Mapped[date] = mapped_column(Date(), nullable=False)
    event: Mapped[str] = mapped_column(Text(), nullable=False)
    reaction: Mapped[str] = mapped_column(Text(), nullable=False)
    # Дополнения, дописанные после сохранения записи; несколько подряд разделены пустой строкой
    addition: Mapped[str] = mapped_column(Text(), nullable=True)
    rating: Mapped[int] = mapped_column(Integer(), nullable=True)
    portrait_match_score: Mapped[int] = mapped_column(Integer(), nullable=True)
    portrait_match_explanation: Mapped[str] = mapped_column(Text(), nullable=True)
    journey: Mapped[dict | None] = mapped_column(JSON(none_as_null=True), nullable=True)

class PersonalityPortrait(BaseModel):
    __tablename__ = "personality_portraits"

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    user: Mapped["User"] = relationship("User")
    
    content: Mapped[str] = mapped_column(Text(), nullable=False)
    tests_count: Mapped[int] = mapped_column(Integer(), default=0)

    technical_summary: Mapped[str] = mapped_column(Text(), nullable=True)

class PortraitLog(BaseModel):
    __tablename__ = "portrait_logs"
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class AppOpening(Base):
    __tablename__ = "app_openings"

    day: Mapped[date] = mapped_column(Date(), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    opened_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, index=True)


class ContentLog(BaseModel):
    """Событие создания записи дневника или отчёта. Живёт отдельно от самого материала."""
    __tablename__ = "content_logs"

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    kind: Mapped[str] = mapped_column(String(32), nullable=False)
    detail: Mapped[Optional[str]] = mapped_column(String(32))
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow, index=True)


class BehavioralReport(BaseModel):
    __tablename__ = "behavioral_reports"

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    user: Mapped["User"] = relationship("User")

    title: Mapped[str] = mapped_column(String(255), nullable=False)
    period_start: Mapped[date] = mapped_column(Date(), nullable=True)
    period_end: Mapped[date] = mapped_column(Date(), nullable=True)
    content: Mapped[str] = mapped_column(Text(), nullable=False)
    is_read: Mapped[bool] = mapped_column(Boolean(), default=False, server_default="false")

class Friendship(BaseModel):
    __tablename__ = "friendships"

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    friend_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    status: Mapped[str] = mapped_column(String(20), default="pending")  # 'pending', 'accepted'
    
    # We won't add bidirectional relationships to User for now to keep it simple, 
    # we can query Friendship directly.


def pair_card_tables(schema, prefix=""):
    """Стенд использует те же ограничения в своих существующих таблицах test_*."""
    pairs = Table(
        prefix + "card_pairs", schema,
        Column("friendship_id", BigInteger, ForeignKey(Friendship.id, ondelete="CASCADE"), primary_key=True),
        Column("role", String(12), nullable=False),
        CheckConstraint("role IN ('friend', 'partner')"),
    )
    cards = Table(
        prefix + "pair_cards", schema,
        Column("friendship_id", BigInteger, ForeignKey(pairs.c.friendship_id, ondelete="CASCADE"), primary_key=True),
        Column("deck", String(32), primary_key=True),
        Column("slot", SmallInteger, primary_key=True),
        # Стороны соответствуют неизменному порядку user_id, friend_id в принятой заявке.
        Column("sender", String(1000)),
        Column("recipient", String(1000)),
        CheckConstraint("slot >= 0 AND slot < 20"),
    )
    return pairs, cards


card_pairs, pair_cards = pair_card_tables(Base.metadata)


def cabinet_tables(schema):
    """На стенде записи уже существуют и хранятся в отдельной базе."""
    leads = Table(
        "cabinet_leads", schema,
        Column("id", Uuid, primary_key=True, default=uuid4),
        Column("owner_id", BigInteger, ForeignKey(User.id, ondelete="CASCADE"), index=True, nullable=False),
        Column("created_at", DateTime(timezone=True), server_default=func.now(), nullable=False),
        Column("revision", Integer, default=1, nullable=False),
        Column("name", String(80), nullable=False),
        Column("topic", String(160), nullable=False),
        Column("stage", String(16), nullable=False),
        Column("date", String(16), nullable=False),
        Column("todo", String(160), nullable=False),
        Column("note", String(280), nullable=False),
    )

    meetings = Table(
        "cabinet_meetings", schema,
        Column("id", Uuid, primary_key=True, default=uuid4),
        Column("owner", BigInteger, ForeignKey(User.id, ondelete="CASCADE"), index=True, nullable=False),
        Column("token", String(32), unique=True),  # Отзывается после первой личной заявки или закрытия набора.
        Column("kind", String(8), nullable=False),
        Column("host", String(48), nullable=False),
        Column("title", String(80), nullable=False),
        Column("date", String(16), nullable=False),
        Column("sequence", Integer, default=0, nullable=False),
    )

    participants = Table(
        "cabinet_participants", schema,
        Column("id", Uuid, primary_key=True, default=uuid4),
        Column("meeting", Uuid, ForeignKey(meetings.c.id, ondelete="CASCADE"), nullable=False),
        Column("account", BigInteger, ForeignKey(User.id, ondelete="CASCADE"), index=True, nullable=False),
        Column("lead", Uuid, ForeignKey(leads.c.id, ondelete="CASCADE"), unique=True, nullable=False),
        Column("alias", String(48), nullable=False),
        Column("stage", String(12), nullable=False),
        Column("since", Integer, nullable=True),
        UniqueConstraint("meeting", "account"),
    )

    messages = Table(
        "cabinet_messages", schema,
        Column("meeting", Uuid, ForeignKey(meetings.c.id, ondelete="CASCADE"), primary_key=True),
        Column("sequence", Integer, primary_key=True),
        # Только владелец может писать от имени ведущего (sender IS NULL).
        Column("sender", Uuid, ForeignKey(participants.c.id, ondelete="CASCADE"), nullable=True),
        Column("body", String(1200), nullable=False),
        Column("sent_at", DateTime(timezone=True), server_default=func.now(), nullable=False),
    )
    return leads, meetings, participants, messages


def talk_table(schema, name="pair_talks"):
    return Table(
        name, schema,
        Column("friendship_id", BigInteger, ForeignKey(Friendship.id, ondelete="CASCADE"), primary_key=True),
        Column("topic", String(16), primary_key=True),
        Column("depth", SmallInteger, primary_key=True),
        Column("asked_by", BigInteger, nullable=False),
        Column("state", String(12), nullable=False),
        Column("first", String(1000)), Column("second", String(1000)),
        Column("first_focus", String(12)), Column("second_focus", String(12)),
    )


cabinet_leads, cabinet_meetings, cabinet_participants, cabinet_messages = cabinet_tables(Base.metadata)
pair_talks = talk_table(Base.metadata)


class CompatibilityReport(BaseModel):
    __tablename__ = "compatibility_reports"

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    friend_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    compat_type: Mapped[str] = mapped_column(String(50))
    my_gender: Mapped[str] = mapped_column(String(20), nullable=True)
    friend_gender: Mapped[str] = mapped_column(String(20), nullable=True)
    content: Mapped[str] = mapped_column(Text(), nullable=False)


class Bonus(BaseModel):
    """Бонус за первый шаг в приложении (backend/bonuses.py): один на пользователя за каждый вид"""
    __tablename__ = "bonuses"
    __table_args__ = (UniqueConstraint("user_id", "kind", name="uq_bonuses_user_kind"),)

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    kind: Mapped[str] = mapped_column(String(50), nullable=False)
    # 0 — старый шаг без выплаты или тест, ответы которого перешли на следующий.
    amount: Mapped[int] = mapped_column(Integer(), nullable=False, default=0)
    amount_before_exchange: Mapped[Optional[int]] = mapped_column(Integer)
    # Приложение уже показало, что бонус начислен
    seen: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false", nullable=False)


class TrackingLink(BaseModel):
    __tablename__ = "tracking_links"
    
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    code: Mapped[str] = mapped_column(String(64), nullable=False, unique=True)
    partner_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", name="fk_tracking_links_partner", use_alter=True, ondelete="CASCADE"), index=True
    )
    archived: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false", nullable=False)
    diary_reminders_off_by_default: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false", nullable=False)


class PartnerAccount(Base):
    __tablename__ = "partner_accounts"

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    enabled: Mapped[bool] = mapped_column(Boolean, nullable=False)
    payouts_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default="true")
    changed_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)


class ReferralAttribution(BaseModel):
    __tablename__ = "referral_attributions"

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), unique=True)
    inviter_id: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), index=True)
    partner_id: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), index=True)
    source_id: Mapped[Optional[int]] = mapped_column(ForeignKey("tracking_links.id", ondelete="SET NULL"), index=True)
    kind: Mapped[str] = mapped_column(String(16), nullable=False)


class PartnerEarning(BaseModel):
    __tablename__ = "partner_earnings"
    __table_args__ = (CheckConstraint("amount_kopecks > 0", name="ck_partner_earnings_amount"),)

    partner_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    payment_id: Mapped[Optional[int]] = mapped_column(ForeignKey("payments.id"), unique=True)
    amount_kopecks: Mapped[int] = mapped_column(BigInteger, nullable=False)
    available_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)


class PartnerWithdrawal(BaseModel):
    __tablename__ = "partner_withdrawals"
    __table_args__ = (
        CheckConstraint("amount_kopecks > 0", name="ck_partner_withdrawals_amount"),
        CheckConstraint("status IN ('pending', 'paid', 'rejected')", name="ck_partner_withdrawals_status"),
        UniqueConstraint("partner_id", "request_key", name="uq_partner_withdrawals_request"),
    )

    partner_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    amount_kopecks: Mapped[int] = mapped_column(BigInteger, nullable=False)
    status: Mapped[str] = mapped_column(String(12), nullable=False, default="pending")
    request_key: Mapped[str] = mapped_column(String(36), nullable=False)
    resolved_at: Mapped[Optional[datetime]] = mapped_column(DateTime)
    resolved_by: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id"))
    note: Mapped[Optional[str]] = mapped_column(String(240))
    payout_phone: Mapped[Optional[str]] = mapped_column(String(12))
    payout_bank: Mapped[Optional[str]] = mapped_column(String(100))
    payout_card_encrypted: Mapped[Optional[str]] = mapped_column(Text)
    payout_card_last4: Mapped[Optional[str]] = mapped_column(String(4))


class TokenMovement(BaseModel):
    __tablename__ = "token_movements"

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    kind: Mapped[str] = mapped_column(String(16), nullable=False)
    feature: Mapped[Optional[str]] = mapped_column(String(32))
    amount: Mapped[int] = mapped_column(Integer, nullable=False)
    amount_before_exchange: Mapped[Optional[int]] = mapped_column(Integer)
    grant_id: Mapped[Optional[UUID]] = mapped_column()
    granted_by: Mapped[Optional[int]] = mapped_column(BigInteger)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime)
    refunded_at: Mapped[Optional[datetime]] = mapped_column(DateTime)

    __table_args__ = (
        Index("ix_token_movements_user_created", "user_id", "created_at"),
        Index("uq_token_movements_grant_id", grant_id, unique=True, postgresql_where=grant_id.is_not(None)),
    )


class DictationLog(BaseModel):
    """Одна диктовка (backend/dictation.py): по ним проверяется пробная диктовка и строится отчет о скорости"""
    __tablename__ = "dictation_logs"

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    # ok — текст распознан, empty — слов не нашлось, error — сервис распознавания не ответил
    status: Mapped[str] = mapped_column(String(20), nullable=False)
    # Пробная диктовка без Premium: одна на пользователя (считается только status=ok)
    trial: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false", nullable=False)
    audio_seconds: Mapped[float] = mapped_column(Float(), nullable=True)
    # Ожидание в очереди сервиса, само распознавание и весь ответ с загрузкой записи
    wait_seconds: Mapped[float] = mapped_column(Float(), nullable=True)
    process_seconds: Mapped[float] = mapped_column(Float(), nullable=True)
    total_seconds: Mapped[float] = mapped_column(Float(), nullable=True)


class AdminAlert(BaseModel):
    """Алерт для админов (backend/alerts.py): уходит в Telegram и виден в админ-панели.
    Повтор того же вида, пока не прошла пауза, не создает новый алерт, а увеличивает count"""
    __tablename__ = "admin_alerts"

    kind: Mapped[str] = mapped_column(String(50), nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    text: Mapped[str] = mapped_column(Text(), nullable=False)
    count: Mapped[int] = mapped_column(Integer(), default=1, server_default="1", nullable=False)
    last_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=func.now())
    # Админ открыл его в панели
    seen: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false", nullable=False)


class NewYearEntry(Base):
    __tablename__ = "new_year_2027_entries"

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    toy: Mapped[str] = mapped_column(String(16))
    joined_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class NewYearResult(Base):
    __tablename__ = "new_year_2027_result"
    __table_args__ = (CheckConstraint("id = 1", name="one_new_year_result"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=False)
    winner_id: Mapped[Optional[int]] = mapped_column(BigInteger)
    drawn_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
