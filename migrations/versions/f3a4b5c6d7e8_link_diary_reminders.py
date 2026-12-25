"""Allow a tracking link to start users with diary reminders disabled."""
import sqlalchemy as sa
from alembic import op

revision = "f3a4b5c6d7e8"
down_revision = "e2f3a4b5c6d7"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("tracking_links", sa.Column(
        "diary_reminders_off_by_default", sa.Boolean(), nullable=False, server_default=sa.false(),
    ))


def downgrade():
    op.drop_column("tracking_links", "diary_reminders_off_by_default")
