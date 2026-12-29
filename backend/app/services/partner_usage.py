"""Atomic PostgreSQL-backed write limits shared by partner REST and MCP.

The caller owns the transaction. A conditional upsert both increments and
checks the counter, so independent requests cannot collectively cross a cap.
Only a domain-separated SHA-256 owner key and bounded window data are stored.
"""
from __future__ import annotations

import hashlib
import math
import os
from datetime import datetime, timedelta, timezone
from typing import Any, Literal

from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.partner import PartnerUsage

PartnerUsageKind = Literal["write_minute", "chart_day", "question_day"]
_DEFAULT_LIMITS: dict[PartnerUsageKind, int] = {
    "write_minute": 30,
    "chart_day": 100,
    "question_day": 500,
}
_LIMIT_ENV: dict[PartnerUsageKind, str] = {
    "write_minute": "PARTNER_WRITE_LIMIT_PER_MINUTE",
    "chart_day": "PARTNER_CHART_LIMIT_PER_DAY",
    "question_day": "PARTNER_QUESTION_LIMIT_PER_DAY",
}


class PartnerUsageLimitError(Exception):
    """A safe rate/cap rejection with no owner or request data."""

    def __init__(
        self,
        *,
        code: Literal["rate_limited", "cap_reached"],
        limit: int,
        retry_after_seconds: int,
        resets_at: datetime,
    ):
        message = (
            "Partner write rate limit reached"
            if code == "rate_limited"
            else "Partner daily resource cap reached"
        )
        super().__init__(message)
        self.code = code
        self.message = message
        self.limit = limit
        self.retry_after_seconds = retry_after_seconds
        self.resets_at = resets_at

    def payload(self) -> dict[str, Any]:
        return {
            "error": self.code,
            "message": self.message,
            "limit": self.limit,
            "retry_after_seconds": self.retry_after_seconds,
            "resets_at_utc": self.resets_at.isoformat(),
        }


def _utc(now: datetime) -> datetime:
    if now.tzinfo is None:
        return now.replace(tzinfo=timezone.utc)
    return now.astimezone(timezone.utc)


def _window(kind: PartnerUsageKind, now: datetime) -> tuple[datetime, datetime]:
    if kind == "write_minute":
        start = now.replace(second=0, microsecond=0)
        return start, start + timedelta(minutes=1)
    start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    return start, start + timedelta(days=1)


def _limit(kind: PartnerUsageKind) -> int:
    value = int(os.getenv(_LIMIT_ENV[kind], str(_DEFAULT_LIMITS[kind])))
    if value < 1:
        raise ValueError("Partner usage limits must be positive")
    return value


async def reserve_partner_usage(
    db: AsyncSession,
    owner_id: str,
    kind: PartnerUsageKind,
    now: datetime,
) -> None:
    """Consume one unit atomically or raise ``rate_limited``/``cap_reached``.

    No commit or rollback is performed. A rejected conditional update leaves
    the SQLAlchemy session usable and consumes no unit in its own window.
    """
    if kind not in _DEFAULT_LIMITS:
        raise ValueError("Unsupported partner usage kind")
    moment = _utc(now)
    start, expires_at = _window(kind, moment)
    limit = _limit(kind)
    key = hashlib.sha256(f"partner-usage:{owner_id}".encode()).hexdigest()
    result = await db.execute(
        pg_insert(PartnerUsage)
        .values(
            key=key,
            kind=kind,
            window_start=start,
            request_count=1,
            expires_at=expires_at,
        )
        .on_conflict_do_update(
            index_elements=[
                PartnerUsage.key,
                PartnerUsage.kind,
                PartnerUsage.window_start,
            ],
            set_={PartnerUsage.request_count: PartnerUsage.request_count + 1},
            where=PartnerUsage.request_count < limit,
        )
        .returning(PartnerUsage.request_count)
    )
    if result.scalar_one_or_none() is not None:
        return
    raise PartnerUsageLimitError(
        code="rate_limited" if kind == "write_minute" else "cap_reached",
        limit=limit,
        retry_after_seconds=max(1, math.ceil((expires_at - moment).total_seconds())),
        resets_at=expires_at,
    )
