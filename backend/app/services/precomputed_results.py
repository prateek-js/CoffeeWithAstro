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
from app.services.ai_provider import FALLBACK_MARKER
from app.models.rule import Rule

logger = logging.getLogger(__name__)

# Kinds stored in ai_precomputed_result.
KIND_YEARLY_REPORT = "yearly_report"
KIND_CHART_ESSENCE = "chart_essence"

# Bump when build_yearly_facts / build_highlights / the system prompt change
# in a way that should invalidate stored reports (model/prompt edits alone
# do not — the model id and prompt content live outside the stored row, so
# a prompt edit MUST be reflected here or stale reports keep serving).
# Versions per kind: bump when the generation logic for that kind changes
# in a way that should invalidate stored rows (the model id and the kundli/
# rules timestamps live outside these constants but inside each hash).
RESULT_ALGO_VERSIONS = {
    "yearly_report": "1",
    "chart_essence": "1",
}
# Kept for the yearly-report helpers' hash below.
RESULT_ALGO_VERSION = RESULT_ALGO_VERSIONS["yearly_report"]

CHART_ESSENCE_SYSTEM_PROMPT = (
    "You are writing a short private briefing about a person's birth chart "
    "for an astrologer-assistant to use while chatting with them. It is "
    "never shown to the person verbatim. Summarise the chart data below in "
    "everyday English: the person's likely strengths, the main themes of "
    "their life right now (their current long-term period), and what they "
    "are probably focused on. Write 120-180 words as one or two "
    "paragraphs, no headings, no bullet points, no astrological terms a "
    "reader would not understand. Do not give predictions with dates; "
    "describe character, tendencies and focus. Output a single JSON "
    'object: {"essence": "<the briefing text>"}.'
)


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


# ---------------------------------------------------------------------------
# Chart essence (Phase 2A, docs/ai-response-cache-design.md)
# ---------------------------------------------------------------------------


async def essence_inputs_hash(db: AsyncSession, kundli: Kundli, model: str) -> str:
    """Hash of everything a stored chart essence depends on: the essence
    algorithm version, the model, the kundli's birth data (updatedAt) and
    the rules (max updatedAt — Thinking mode leans on them). Deliberately
    time-free: the current dasha is computed fresh per chat turn."""
    newest_rule = await _max_rule_updated_at(db)
    payload = json.dumps(
        [
            RESULT_ALGO_VERSIONS["chart_essence"],
            model,
            _dt_epoch(kundli.updated_at),
            _dt_epoch(newest_rule),
        ],
        separators=(",", ":"),
    )
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


async def get_chart_essence(
    db: AsyncSession, kundli_id: str
) -> Optional[AiPrecomputedResult]:
    """The stored chart-essence row for a kundli, or None."""
    return (
        await db.execute(
            select(AiPrecomputedResult).where(
                AiPrecomputedResult.kundli_id == kundli_id,
                AiPrecomputedResult.kind == KIND_CHART_ESSENCE,
                AiPrecomputedResult.variant == "",
            )
        )
    ).scalar_one_or_none()


async def store_chart_essence(
    db: AsyncSession,
    *,
    kundli_id: str,
    inputs_hash: str,
    essence: str,
    model: str,
) -> None:
    """Insert or overwrite the chart essence. Failures are logged and
    swallowed — chat works without it (the long chart summary is used)."""
    try:
        stmt = pg_insert(AiPrecomputedResult).values(
            id=str(uuid.uuid4()),
            kundli_id=kundli_id,
            kind=KIND_CHART_ESSENCE,
            variant="",
            inputs_hash=inputs_hash,
            content={"essence": essence},
            engine="chart_essence",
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
                    "model": stmt.excluded.model,
                    "updatedAt": func.now(),
                },
            )
        )
        await db.commit()
    except Exception:
        logger.exception(
            "precomputed_results: storing chart essence failed (kundli=%s)",
            kundli_id,
        )


def parse_essence(raw_text: str) -> Optional[str]:
    """The briefing text from the model's JSON output, or None when the
    answer is unusable (failure, non-JSON, missing/empty/oversized text)."""
    if not raw_text or raw_text.lstrip().startswith(FALLBACK_MARKER):
        return None
    try:
        parsed = json.loads(raw_text)
    except (json.JSONDecodeError, ValueError):
        return None
    if not isinstance(parsed, dict):
        return None
    essence = parsed.get("essence")
    if not isinstance(essence, str) or not essence.strip():
        return None
    essence = essence.strip()
    # A runaway generation is not an essence; chat falls back to the
    # chart summary rather than storing a second system prompt's worth.
    if len(essence) > 2000:
        return None
    return essence
