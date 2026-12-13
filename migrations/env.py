import asyncio
from logging.config import fileConfig
from pathlib import Path

from alembic import context
from sqlalchemy import inspect, pool, select
from sqlalchemy.ext.asyncio import create_async_engine

from backend.database.base import Base
from settings import settings

config = context.config
fileConfig(config.config_file_name, disable_existing_loggers=False)
target_metadata = Base.metadata
BASELINE = "b9c0d1e2f3a4"


def run_migrations_offline():
    context.configure(url=settings.url, target_metadata=target_metadata, literal_binds=True)
    with context.begin_transaction():
        context.run_migrations()


def migrate(connection):
    context.configure(connection=connection, target_metadata=target_metadata)
    with context.begin_transaction():
        migration = context.get_context()
        to_head = migration.opts.get("destination_rev") == "head"
        if to_head and not migration.get_current_heads():
            # Historical revisions depend on tables once created outside Alembic.
            # Only initialize an empty database. Never replay balance conversions
            # or silently adopt an existing installation without a version.
            tables = set(inspect(connection).get_table_names()) - {"alembic_version"}
            if tables:
                raise RuntimeError("Unversioned database is not empty. Verify schema and data before migration.")
            schema = Path(__file__).with_name(f"{BASELINE}.sql").read_text(encoding="utf-8")
            for statement in schema.split(";"):
                if statement.strip():
                    connection.exec_driver_sql(statement)
            migration.stamp(context.script, BASELINE)

        context.run_migrations()
        if to_head:
            # Missing tables or columns must roll back the upgrade, including its version.
            for table in target_metadata.sorted_tables:
                connection.execute(select(table).limit(0))


async def run_migrations_online():
    engine = create_async_engine(settings.url, poolclass=pool.NullPool)
    try:
        async with engine.connect() as connection:
            await connection.run_sync(migrate)
    finally:
        await engine.dispose()


if context.is_offline_mode():
    run_migrations_offline()
else:
    asyncio.run(run_migrations_online())
