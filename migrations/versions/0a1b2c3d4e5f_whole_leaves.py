"""Exchange 30 old leaves for one new leaf, rounded up per balance."""
import sqlalchemy as sa
from alembic import op

revision = "0a1b2c3d4e5f"
down_revision = "f3a4b5c6d7e8"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("users", sa.Column("test_answer_remainder", sa.Integer(), nullable=False, server_default="0"))
    op.add_column("payments", sa.Column("topup_leaves", sa.Integer()))
    # Снимок до округления нужен для сверки. Баланс пересчитывается один раз,
    # независимо от полноты истории и округления отдельных операций.
    for table, field in (("users", "balance"), ("bonuses", "amount"), ("token_movements", "amount")):
        op.add_column(table, sa.Column(f"{field}_before_exchange", sa.Integer()))
        op.execute(f"""
            UPDATE {table}
            SET {field}_before_exchange = {field}, {field} = ceil({field}::numeric / 30)::integer
        """)
    # Рублёвые суммы и статусы платежей не меняются. Старые заказы могли
    # оформляться на любое целое число рублей, в том числе не кратное трём.
    op.execute("""
        UPDATE payments SET topup_leaves = ceil(amount::numeric / 3)::integer
        WHERE is_topup AND amount > 0
    """)


def downgrade():
    # Откат из снимка безопасен только до первых операций в новых единицах.
    changed = op.get_bind().scalar(sa.text("""
        SELECT EXISTS (
            SELECT 1 FROM users
            WHERE balance <> ceil(coalesce(balance_before_exchange, 0)::numeric / 30)
               OR test_answer_remainder <> 0
        ) OR EXISTS (SELECT 1 FROM token_movements WHERE amount_before_exchange IS NULL)
          OR EXISTS (SELECT 1 FROM bonuses WHERE amount_before_exchange IS NULL)
    """))
    if changed:
        raise RuntimeError("New leaf activity exists. Refusing to overwrite live balances with the exchange snapshot.")
    for table, field in (("users", "balance"), ("bonuses", "amount"), ("token_movements", "amount")):
        op.execute(f"UPDATE {table} SET {field} = {field}_before_exchange WHERE {field}_before_exchange IS NOT NULL")
        op.drop_column(table, f"{field}_before_exchange")
    op.drop_column("payments", "topup_leaves")
    op.drop_column("users", "test_answer_remainder")
