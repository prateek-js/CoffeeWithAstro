"""
Precomputed AI results (docs/ai-response-cache-design.md, Phase 2A).

One durable generated result per (kundli, kind, variant) in the
`ai_precomputed_result` table. First use: the yearly report — reopening a
year (including a page refresh) serves the stored report WITHOUT consuming
a credit or calling the provider, matching the UI's "revisiting a year you
already generated is free" promise. Unlike the Phase 1 exact-match cache
there is no TTL: a row is served while `inputsHash` still matches the
chart's current inputs, and is overwritten when the user regenerates.

Invalidation: `inputs_hash` covers everything the report depends on that
can change without the request changing —
  - RESULT_ALGO_VERSION: bump when the facts/highlight/prompt code changes
    (charts are recomputed from birth data, so a chart-code change would
    otherwise keep serving old reports),
  - the resolved model id (a settings change or a tier upgrade),
  - the kundli row's updatedAt (any birth-data edit via the frontend PATCH),
  - the newest rule updatedAt (admin rule edits change the rules context).

All functions run on the CALLER's session (the router's request
transaction), unlike ai_cache which owns its sessions: here the router
already holds `db`, and a stored report must be committed/rolled back with
the request that served or created it.
"""
from __future__ import annotations

import hashlib
import json
import logging
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, Optional

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.ai_precomputed_result import AiPrecomputedResult
from app.models.kundli import Kundli
from app.models.rule import Rule

logger = logging.getLogger(__name__)

# Kinds stored in ai_precomputed_result.
KIND_YEARLY_REPORT = "yearly_report"

# Bump when build_yearly_facts / build_highlights / the system prompt change
# in a way that should invalidate stored reports (model/prompt edits alone
# do not — the model id and prompt content live outside the stored row, so
# a prompt edit MUST be reflected here or stale reports keep serving).
RESULT_ALGO_VERSION = "1"


def _dt_epoch(value: Optional[datetime]) -> str:
    if value is None:
        return "0"
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return str(int(value.timestamp()))


async def _max_rule_updated_at(db: AsyncSession):
    return (
        await db.execute(select(func.max(Rule.updated_at)))
    ).scalar_one_or_none()


async def yearly_inputs_hash(db: AsyncSession, kundli: Kundli, model: str) -> str:
    """Hash of everything a stored yearly report depends on (see module
    docstring). Cheap: one MAX() over rules; the kundli row is in hand."""
    newest_rule = await _max_rule_updated_at(db)
    payload = json.dumps(
        [
            RESULT_ALGO_VERSION,
            model,
            _dt_epoch(kundli.updated_at),
            _dt_epoch(newest_rule),
        ],
        separators=(",", ":"),
    )
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


async def get_yearly_result(
    db: AsyncSession, kundli_id: str, year: int
) -> Optional[AiPrecomputedResult]:
    """The stored yearly-report row for (kundli, year), or None."""
    return (
        await db.execute(
            select(AiPrecomputedResult).where(
                AiPrecomputedResult.kundli_id == kundli_id,
                AiPrecomputedResult.kind == KIND_YEARLY_REPORT,
                AiPrecomputedResult.variant == str(year),
            )
        )
    ).scalar_one_or_none()


async def store_yearly_result(
    db: AsyncSession,
    *,
    kundli_id: str,
    year: int,
    inputs_hash: str,
    content: Dict[str, Any],
    engine: str,
    model: str,
) -> None:
    """Insert or overwrite the report for (kundli, year). Failures are
    logged and swallowed — storing is an optimisation, never a requirement."""
    try:
        stmt = pg_insert(AiPrecomputedResult).values(
            # The PK has no DB default: Prisma's @default(cuid()) only fires
            # on Prisma writes, and this table is written via SQLAlchemy —
            # so generate the id here (same as services/agent_usage.py).
            id=str(uuid.uuid4()),
            kundli_id=kundli_id,
            kind=KIND_YEARLY_REPORT,
            variant=str(year),
            inputs_hash=inputs_hash,
            content=content,
            engine=engine,
            model=model,
        )
        await db.execute(
            stmt.on_conflict_do_update(
                index_elements=[
                    AiPrecomputedResult.kundli_id,
                    AiPrecomputedResult.kind,
                    AiPrecomputedResult.variant,
                ],
                set_={
                    "inputsHash": stmt.excluded.inputsHash,
                    "content": stmt.excluded.content,
                    "engine": stmt.excluded.engine,
                    "model": stmt.excluded.model,
                    "updatedAt": func.now(),
                },
            )
        )
        await db.commit()
    except Exception:
        logger.exception(
            "precomputed_results: storing yearly report failed (kundli=%s year=%s)",
            kundli_id,
            year,
        )
