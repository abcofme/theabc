"""Allow partner analytics and tracking links without earnings or withdrawals."""
import sqlalchemy as sa
from alembic import op

revision = "c0d1e2f3a4b5"
down_revision = "b9c0d1e2f3a4"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("partner_accounts", sa.Column("payouts_enabled", sa.Boolean(), nullable=False, server_default=sa.true()))


def downgrade():
    op.drop_column("partner_accounts", "payouts_enabled")
