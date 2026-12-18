"""Identify manual leaf grants and their administrators."""
import sqlalchemy as sa
from alembic import op

revision = "e2f3a4b5c6d7"
down_revision = "d1e2f3a4b5c6"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("token_movements", sa.Column("grant_id", sa.Uuid()))
    op.add_column("token_movements", sa.Column("granted_by", sa.BigInteger()))
    op.create_index("uq_token_movements_grant_id", "token_movements", ["grant_id"],
                    unique=True, postgresql_where=sa.text("grant_id IS NOT NULL"))


def downgrade():
    op.drop_index("uq_token_movements_grant_id", table_name="token_movements")
    op.drop_column("token_movements", "granted_by")
    op.drop_column("token_movements", "grant_id")
