"""Личный бесплатный период в основной Азбуке."""
from alembic import op
import sqlalchemy as sa

from settings import settings

revision = "5e6f7a8b9c0d"
down_revision = "4d5e6f7a8b9c"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("users", sa.Column("free_access_until", sa.DateTime(), nullable=True))
    if settings.INTRO_FREE_ACCESS:
        # Единственный момент старта для уже открывавших приложение. Для тех,
        # кто запускал только бота, дата появится при первом открытии Азбуки.
        # Действующую подписку сдвигаем, бессрочный доступ администратора не меняем.
        op.execute("""
            UPDATE users
            SET free_access_until = timezone('UTC', now()) + interval '21 days',
                premium_until = CASE
                    WHEN premium_until > timezone('UTC', now()) AND premium_until < timestamp '2099-01-01'
                    THEN premium_until + interval '21 days' ELSE premium_until END
            WHERE has_opened_app IS TRUE OR first_opened_at IS NOT NULL
        """)


def downgrade():
    op.drop_column("users", "free_access_until")
