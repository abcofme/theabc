"""Подарочные сертификаты Premium от администратора."""
import sqlalchemy as sa
from alembic import op

revision = "7a8b9c0d1e2f"
down_revision = "6f7a8b9c0d1e"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "admin_gifts",
        sa.Column("id", sa.BigInteger(), primary_key=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.Column("grant_id", sa.Uuid(), nullable=False, unique=True),
        sa.Column("sender_id", sa.BigInteger(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("recipient_id", sa.BigInteger(), sa.ForeignKey("users.id")),
        sa.Column("code", sa.String(32), nullable=False, unique=True),
        sa.Column("days", sa.Integer(), nullable=False),
        sa.Column("style", sa.String(16), nullable=False),
        sa.Column("to_name", sa.String(20), nullable=False),
        sa.Column("from_name", sa.String(20), nullable=False),
        sa.Column("sending_at", sa.DateTime()),
        sa.Column("sent_at", sa.DateTime()),
        sa.Column("claimed_by", sa.BigInteger(), sa.ForeignKey("users.id")),
        sa.Column("claimed_at", sa.DateTime()),
        sa.CheckConstraint("days IN (30, 90, 180, 360)", name="admin_gifts_days"),
    )
    op.create_index("admin_gifts_history", "admin_gifts", ["sender_id", "id"])


def downgrade():
    op.drop_table("admin_gifts")
