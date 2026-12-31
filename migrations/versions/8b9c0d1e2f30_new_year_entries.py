"""Личные заявки на новогодний розыгрыш отдельно от пробных игрушек."""
import sqlalchemy as sa
from alembic import op

revision = "8b9c0d1e2f30"
down_revision = "7a8b9c0d1e2f"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "new_year_2027_entries",
        sa.Column("user_id", sa.BigInteger(), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("toy", sa.String(16), nullable=False),
        sa.Column("joined_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )

    op.create_table(
        "new_year_2027_result",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=False),
        sa.Column("winner_id", sa.BigInteger()),
        sa.Column("drawn_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("id = 1", name="one_new_year_result"),
    )


def downgrade():
    op.drop_table("new_year_2027_result")
    op.drop_table("new_year_2027_entries")
