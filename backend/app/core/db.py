"""The database engine and one session per request."""

from collections.abc import Callable, Iterator
from contextlib import AbstractContextManager
from functools import lru_cache

from sqlalchemy import Engine, create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import get_settings


@lru_cache
def get_engine() -> Engine:
    return create_engine(
        get_settings().database_url,
        # Neon suspends after a few idle minutes; this replaces connections that died meanwhile.
        pool_pre_ping=True,
        connect_args={"connect_timeout": 10},
    )


@lru_cache
def get_sessionmaker() -> sessionmaker[Session]:
    return sessionmaker(get_engine(), autoflush=False, expire_on_commit=False)


def get_session() -> Iterator[Session]:
    with get_sessionmaker()() as session:
        yield session


# Opens a session of its own, for work that outlives the request's session.
Sessions = Callable[[], AbstractContextManager[Session]]


def get_sessions() -> Sessions:
    """For a background task: it runs after the response, once the request's session is
    closed."""
    return get_sessionmaker()
