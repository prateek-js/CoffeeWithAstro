"""Prisma-mirrored public place cache, provider gate and usage buckets.

Only hashes are persisted for query/client identities. The cache and usage
rows carry finite expirations and are deleted opportunistically by the public
sky service; they are not account or analytics records.
"""
from __future__ import annotations

from datetime import datetime
from typing import Any

from sqlalchemy import Index, Integer, PrimaryKeyConstraint, String, func
from sqlalchemy.dialects.postgresql import CHAR, JSONB, TIMESTAMP
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class SkyPlaceProviderState(Base):
    __tablename__ = "sky_place_provider_state"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, server_default="1")
    next_allowed_at: Mapped[datetime] = mapped_column(
        "nextAllowedAt",
        TIMESTAMP(timezone=True, precision=3),
        server_default=func.now(),
        nullable=False,
    )


class SkyPlaceCache(Base):
    __tablename__ = "sky_place_cache"
    __table_args__ = (
        Index("sky_place_cache_expiresAt_idx", "expiresAt"),
    )

    query_hash: Mapped[str] = mapped_column(
        "queryHash", CHAR(64), primary_key=True
    )
    results: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONB, nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        "createdAt",
        TIMESTAMP(timezone=True, precision=3),
        server_default=func.now(),
        nullable=False,
    )
    expires_at: Mapped[datetime] = mapped_column(
        "expiresAt", TIMESTAMP(timezone=True, precision=3), nullable=False
    )


class SkyPublicUsage(Base):
    __tablename__ = "sky_public_usage"
    __table_args__ = (
        PrimaryKeyConstraint("key", "kind", "windowStart", name="sky_public_usage_pkey"),
        Index("sky_public_usage_expiresAt_idx", "expiresAt"),
    )

    key: Mapped[str] = mapped_column(CHAR(64), nullable=False)
    kind: Mapped[str] = mapped_column(String, nullable=False)
    window_start: Mapped[datetime] = mapped_column(
        "windowStart", TIMESTAMP(timezone=True, precision=3), nullable=False
    )
    request_count: Mapped[int] = mapped_column(
        "requestCount", Integer, nullable=False
    )
    expires_at: Mapped[datetime] = mapped_column(
        "expiresAt", TIMESTAMP(timezone=True, precision=3), nullable=False
    )
