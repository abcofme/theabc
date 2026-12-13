from sqlalchemy.ext.asyncio import (
    AsyncSession,
    AsyncEngine,
    create_async_engine,
    async_sessionmaker,
)


def create_async_engine_db(
        url: str,
        echo: bool,
) -> AsyncEngine:
    return create_async_engine(url=url, echo=echo, hide_parameters=True)


def async_session_db(
        engine: AsyncEngine,
        expire_on_commit: bool,
) -> async_sessionmaker[AsyncSession]:
    return async_sessionmaker(bind=engine, expire_on_commit=expire_on_commit)
