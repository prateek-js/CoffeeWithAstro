"""
Per-grant DAILY credit cap for the /agent/v1 API (TASK-053, Phase 3).

Every billed agent chat question counts against its grant's daily cap —
whether it was paid from the user's free question allowance or their token
balance — IN ADDITION to the normal user-level quota (ai_quota.py). The
effective cap is the grant's own daily_credit_cap when set, otherwise the
configurable default (AGENT_DEFAULT_DAILY_CREDIT_CAP, default 5/day).

Enforcement runs BEFORE the AI call and is race-safe: usage is written via
a single atomic conditional upsert,

    INSERT INTO agent_daily_usage (grant_id, day, credits_used)
    VALUES (:grant_id, :day, :rate)
    ON CONFLICT (grant_id, day) DO UPDATE
      SET credits_used = agent_daily_usage.credits_used + :rate
      WHERE agent_daily_usage.credits_used + :rate <= :cap
    RETURNING credits_used

The unique index on (grant_id, day) serializes concurrent requests for the
same grant onto one row, and the conditional DO UPDATE makes the cap check
part of the write itself — a request whose increment would exceed the cap
updates zero rows, and the empty RETURNING is the "cap reached" signal.
There is no read-then-write window to race through.

When the AI call later fails and the user-level quota is refunded
(ai_quota.refund_quota), the caller must also refund the cap usage here
(refund_agent_usage) so a failed call never consumes the grant's daily
allowance.

Note on the unique index: the upsert's conflict target is (grant_id, day).
Both in tests (SQLite) and production (Postgres) this compiles to the
native ON CONFLICT arithmetic; the row that wins the index race admits the
request, the loser sees zero rows updated.
"""
from __future__ import annotations

import logging
import uuid
from dataclasses import dataclass
from datetime import date, datetime, timezone

from sqlalchemy import case, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai_quota_config import (
    FEATURE_CHAT,
    get_agent_default_daily_credit_cap,
    get_credit_rate,
)  # noqa: F401  (FEATURE_CHAT re-exported for feature_credit_rate callers)
from app.models.agent_daily_usage import AgentDailyUsage
from app.models.agent_grant import AgentGrant

logger = logging.getLogger(__name__)


@dataclass
class CapState:
    """Snapshot of one grant's daily cap state (for responses)."""

    cap: int
    used: int
    remaining: int
    # UTC day the tally counts against; "when it resets" for clients.
    day: str


def _utc_day(now: datetime | None = None) -> date:
    """The UTC calendar day usage counts against (day = UTC day)."""
    moment = now or datetime.now(timezone.utc)
    if moment.tzinfo is not None:
        moment = moment.astimezone(timezone.utc)
    return moment.date()


async def resolve_daily_cap(db: AsyncSession, grant_id: str) -> int:
    """
    The cap that applies to `grant_id` today: the grant's own
    daily_credit_cap when set, else the configurable default. Reads the
    grant row; a grant that vanished between auth and here fails closed to
    the default (the next get_agent_user re-check will 401 anyway).
    """
    result = await db.execute(select(AgentGrant).where(AgentGrant.id == grant_id))
    grant = result.scalar_one_or_none()
    if grant is not None and grant.daily_credit_cap is not None:
        return grant.daily_credit_cap
    return get_agent_default_daily_credit_cap()


async def consume_daily_cap(
    db: AsyncSession, grant_id: str, *, rate: int, cap: int
) -> bool:
    """
    Atomically bill `rate` credits against `grant_id`'s daily cap.

    Returns True when the increment landed (the request is admitted);
    False when it would have exceeded `cap` (the request must be rejected
    with cap_reached). The condition lives inside the upsert, so concurrent
    requests for the same grant+day serialize on the row's unique index and
    cannot collectively exceed the cap.
    """
    day = _utc_day()
    stmt = (
        pg_insert(AgentDailyUsage)
        .values(
            id=str(uuid.uuid4()),
            grant_id=grant_id,
            day=day,
            credits_used=rate,
        )
        .on_conflict_do_update(
            index_elements=[AgentDailyUsage.grant_id, AgentDailyUsage.day],
            set_={AgentDailyUsage.credits_used: AgentDailyUsage.credits_used + rate},
            where=AgentDailyUsage.credits_used + rate <= cap,
        )
        .returning(AgentDailyUsage.credits_used)
    )
    result = await db.execute(stmt)
    row = result.scalar_one_or_none()
    if row is not None:
        await db.commit()
        return True
    # The conditional DO UPDATE matched no row: either the cap is exhausted
    # or a concurrent request took the last slot first. Either way: reject.
    await db.rollback()
    return False


async def refund_daily_cap(
    db: AsyncSession, grant_id: str, *, rate: int
) -> None:
    """
    Reverse one consumption made by consume_daily_cap for `grant_id` —
    used when the AI call fails after admission and the user-level quota
    is refunded (ai_quota.refund_quota). A failed call must not burn the
    grant's daily allowance.

    Mirrors the refund discipline of refund_quota: decrement `rate`,
    bounded at 0; log-and-swallow any failure so the refund can never mask
    the response already being served. Insert-with-refund is safe too: the
    upsert writes max(rate - rate, 0) = 0 credits if no row exists yet
    (the consumption's INSERT lost its commit — nothing to refund, and the
    row it creates is a correct 0).
    """
    try:
        day = _utc_day()
        stmt = (
            pg_insert(AgentDailyUsage)
            .values(
                id=str(uuid.uuid4()),
                grant_id=grant_id,
                day=day,
                credits_used=0,
            )
            .on_conflict_do_update(
                index_elements=[AgentDailyUsage.grant_id, AgentDailyUsage.day],
                set_={
                    AgentDailyUsage.credits_used: case(
                        (
                            AgentDailyUsage.credits_used > rate,
                            AgentDailyUsage.credits_used - rate,
                        ),
                        else_=0,
                    )
                },
            )
        )
        await db.execute(stmt)
        await db.commit()
    except Exception:
        logger.exception(
            "refund_daily_cap: failed to refund %d credit(s) for grant %s — "
            "the cap charge stands",
            rate,
            grant_id,
        )


async def get_cap_state(
    db: AsyncSession, grant_id: str, *, cap: int, now: datetime | None = None
) -> CapState:
    """
    Snapshot of the grant's usage against `cap` for the current UTC day,
    for API responses. A day with no usage row reads as used=0.
    """
    day = _utc_day(now)
    result = await db.execute(
        select(AgentDailyUsage.credits_used).where(
            AgentDailyUsage.grant_id == grant_id,
            AgentDailyUsage.day == day,
        )
    )
    used = result.scalar_one_or_none() or 0
    return CapState(
        cap=cap,
        used=used,
        remaining=max(0, cap - used),
        day=day.isoformat(),
    )


def feature_credit_rate(feature: str) -> int:
    """
    Credits per billed use of `feature` (the shared FEATURE_CREDIT_RATES,
    read at consumption time so env overrides apply without code edits).

    The agent cap bills every quota-consuming feature at ITS OWN rate:
    chat at `chat_credit_rate()` (kept as the named case the Phase 3 router
    uses), jaimini_reading and prediction at their own keys. A feature that
    does not consume user credits (the deterministic transit forecast) must
    never reach this — the cap counts only real charges.
    """
    return get_credit_rate(feature)


def chat_credit_rate() -> int:
    """Credits per billed chat question (the shared FEATURE_CREDIT_RATES)."""
    return feature_credit_rate(FEATURE_CHAT)
