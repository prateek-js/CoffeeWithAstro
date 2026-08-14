"""
Async database engine and session factory using asyncpg + SQLAlchemy 2.0.

DATABASE_URL is read from Settings (config.py). The URL must use the
postgresql+asyncpg:// scheme; if a plain postgresql:// URL is provided it is
converted automatically.

get_db() is a FastAPI dependency that yields an AsyncSession and guarantees
the session is closed after the request completes.
"""

import logging
from collections.abc import AsyncGenerator

from sqlalchemy.ext.asyncio import (
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.orm import DeclarativeBase

from app.config import settings

logger = logging.getLogger(__name__)


def _build_async_url(url: str) -> str:
    """Ensure the DATABASE_URL uses the asyncpg driver scheme."""
    if url.startswith("postgresql://") or url.startswith("postgres://"):
        # Replace the scheme; asyncpg requires postgresql+asyncpg://
        url = url.replace("postgres://", "postgresql://", 1)
        if not url.startswith("postgresql+asyncpg://"):
            url = url.replace("postgresql://", "postgresql+asyncpg://", 1)
    return url


# Build the async URL (may be empty string at import time if not configured)
_async_url = _build_async_url(settings.DATABASE_URL) if settings.DATABASE_URL else None

# Engine is created lazily; it is None when DATABASE_URL is not set.
engine = (
    create_async_engine(
        _async_url,
        echo=False,
        pool_pre_ping=True,
    )
    if _async_url
    else None
)

AsyncSessionLocal = (
    async_sessionmaker(
        engine,
        class_=AsyncSession,
        expire_on_commit=False,
    )
    if engine
    else None
)


class Base(DeclarativeBase):
    """Declarative base class shared by all SQLAlchemy models."""
    pass


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    """
    FastAPI dependency: yield an AsyncSession, close it when done.

    Raises RuntimeError if DATABASE_URL is not configured, so endpoints that
    require DB access will return 500 instead of hanging.
    """
    if AsyncSessionLocal is None:
        raise RuntimeError(
            "DATABASE_URL is not configured. Cannot create a database session."
        )
    async with AsyncSessionLocal() as session:
        try:
            yield session
        finally:
            await session.close()
