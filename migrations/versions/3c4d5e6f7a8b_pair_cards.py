"""Общий формат отношений и ответы на карточки для двоих."""

import sqlalchemy as sa
from alembic import op

revision = "3c4d5e6f7a8b"
down_revision = "2a3b4c5d6e7f"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "card_pairs",
        sa.Column("friendship_id", sa.BigInteger(), sa.ForeignKey("friendships.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("role", sa.String(12), nullable=False),
        sa.CheckConstraint("role IN ('friend', 'partner')"),
    )
    op.create_table(
        "pair_cards",
        sa.Column("friendship_id", sa.BigInteger(), sa.ForeignKey("card_pairs.friendship_id", ondelete="CASCADE"), primary_key=True),
        sa.Column("deck", sa.String(32), primary_key=True),
        sa.Column("slot", sa.SmallInteger(), primary_key=True),
        sa.Column("sender", sa.String(1000)),
        sa.Column("recipient", sa.String(1000)),
        sa.CheckConstraint("slot >= 0 AND slot < 20"),
    )


def downgrade():
    op.drop_table("pair_cards")
    op.drop_table("card_pairs")
