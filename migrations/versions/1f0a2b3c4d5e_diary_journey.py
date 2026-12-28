"""Вопрос к дневнику и отметки о выбранном действии хранятся вместе с записью."""

from alembic import op
import sqlalchemy as sa

revision = "1f0a2b3c4d5e"
down_revision = "0a1b2c3d4e5f"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("diary_entries", sa.Column("journey", sa.JSON(none_as_null=True), nullable=True))


def downgrade():
    op.drop_column("diary_entries", "journey")
