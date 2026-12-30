"""Личная история диалога с дневником."""
import sqlalchemy as sa
from alembic import op

revision = "6f7a8b9c0d1e"
down_revision = "5e6f7a8b9c0d"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "diary_chat",
        sa.Column("id", sa.BigInteger(), primary_key=True),
        sa.Column("owner", sa.BigInteger(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("message_id", sa.Uuid(), nullable=False),
        sa.Column("words", sa.Text(), nullable=False),
        sa.Column("reply", sa.Text(), nullable=False),
        sa.Column("sent", sa.BigInteger(), nullable=False),
        sa.Column("received", sa.BigInteger(), nullable=False),
        sa.UniqueConstraint("owner", "message_id"),
    )
    op.create_index("diary_chat_page", "diary_chat", ["owner", "id"])


def downgrade():
    op.drop_table("diary_chat")
