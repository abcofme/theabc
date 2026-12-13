import asyncio
from alembic import command
from alembic.config import Config

from paths import ALEMBIC_FILE


def create_migration():
    name = input('Please input name [update]: ') or 'update'
    config = Config(ALEMBIC_FILE, ini_section="alembic")

    result = command.revision(config, autogenerate=True, message=name)

    if result:
        print(result)
    else:
        print('No migrations needed!')


if __name__ == "__main__":
    create_migration()


async def run_async_upgrade():
    await asyncio.to_thread(command.upgrade, Config(str(ALEMBIC_FILE)), "head")
