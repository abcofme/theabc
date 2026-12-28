"""Одноразовые подарки Premium."""

import sqlalchemy as sa
from alembic import op

revision = "2a3b4c5d6e7f"
down_revision = "1f0a2b3c4d5e"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("payments", sa.Column("is_premium_gift", sa.Boolean(), nullable=False, server_default="false"))
    op.create_table(
        "premium_gifts",
        sa.Column("id", sa.BigInteger(), primary_key=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.Column("payment_id", sa.BigInteger(), sa.ForeignKey("payments.id"), nullable=False, unique=True),
        sa.Column("code", sa.String(32), unique=True, nullable=False),
        sa.Column("claimed_by", sa.BigInteger(), sa.ForeignKey("users.id")),
        sa.Column("claimed_at", sa.DateTime()),
    )


def downgrade():
    op.drop_table("premium_gifts")
    op.drop_column("payments", "is_premium_gift")
