"""Личный кабинет, встречи и двусторонние ответы по приглашениям."""
from alembic import op
import sqlalchemy as sa


revision = "4d5e6f7a8b9c"
down_revision = "3c4d5e6f7a8b"
branch_labels = None
depends_on = None


def _cabinet():
    op.create_table(
        "cabinet_leads",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("owner_id", sa.BigInteger(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("revision", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(80), nullable=False),
        sa.Column("topic", sa.String(160), nullable=False),
        sa.Column("stage", sa.String(16), nullable=False),
        sa.Column("date", sa.String(16), nullable=False),
        sa.Column("todo", sa.String(160), nullable=False),
        sa.Column("note", sa.String(280), nullable=False),
    )
    op.create_index("ix_cabinet_leads_owner_id", "cabinet_leads", ["owner_id"])
    op.create_table(
        "cabinet_meetings",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("owner", sa.BigInteger(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("token", sa.String(32), unique=True),
        sa.Column("kind", sa.String(8), nullable=False),
        sa.Column("host", sa.String(48), nullable=False),
        sa.Column("title", sa.String(80), nullable=False),
        sa.Column("date", sa.String(16), nullable=False),
        sa.Column("sequence", sa.Integer(), nullable=False),
    )
    op.create_index("ix_cabinet_meetings_owner", "cabinet_meetings", ["owner"])
    op.create_table(
        "cabinet_participants",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("meeting", sa.Uuid(), sa.ForeignKey("cabinet_meetings.id", ondelete="CASCADE"), nullable=False),
        sa.Column("account", sa.BigInteger(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("lead", sa.Uuid(), sa.ForeignKey("cabinet_leads.id", ondelete="CASCADE"), nullable=False, unique=True),
        sa.Column("alias", sa.String(48), nullable=False),
        sa.Column("stage", sa.String(12), nullable=False),
        sa.Column("since", sa.Integer()),
        sa.UniqueConstraint("meeting", "account"),
    )
    op.create_index("ix_cabinet_participants_account", "cabinet_participants", ["account"])
    op.create_table(
        "cabinet_messages",
        sa.Column("meeting", sa.Uuid(), sa.ForeignKey("cabinet_meetings.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("sequence", sa.Integer(), primary_key=True),
        sa.Column("sender", sa.Uuid(), sa.ForeignKey("cabinet_participants.id", ondelete="CASCADE")),
        sa.Column("body", sa.String(1200), nullable=False),
        sa.Column("sent_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )


def _preview():
    return not op.get_context().as_sql and op.get_bind().engine.url.database == "theabc_preview"


def upgrade():
    # До миграции изолированный стенд уже создавал cabinet_* в своей базе.
    if not _preview() or not sa.inspect(op.get_bind()).has_table("cabinet_leads"):
        _cabinet()
    op.create_table(
        "pair_talks",
        sa.Column("friendship_id", sa.BigInteger(), sa.ForeignKey("friendships.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("topic", sa.String(16), primary_key=True),
        sa.Column("depth", sa.SmallInteger(), primary_key=True),
        sa.Column("asked_by", sa.BigInteger(), nullable=False),
        sa.Column("state", sa.String(12), nullable=False),
        sa.Column("first", sa.String(1000)),
        sa.Column("second", sa.String(1000)),
        sa.Column("first_focus", sa.String(12)),
        sa.Column("second_focus", sa.String(12)),
    )


def downgrade():
    op.drop_table("pair_talks")
    if not _preview():
        op.drop_table("cabinet_messages")
        op.drop_table("cabinet_participants")
        op.drop_table("cabinet_meetings")
        op.drop_table("cabinet_leads")
