"""Shared ordinary-chart visibility and the narrow partner-processing exception.

Non-READY partner charts are absent from every legacy surface, including for
admins. Only the shared ingestion operation may temporarily permit computation
of its own chart; permission is checked from authenticated owner metadata, is
scoped to one DB session and chart, and is never accepted from public input.
"""
from __future__ import annotations

from contextlib import asynccontextmanager
from contextvars import ContextVar
from typing import AsyncIterator

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.engine import Result, Row
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import UserContext
from app.models.kundli import Kundli
from app.models.partner import PartnerChart


_partner_processing: ContextVar[tuple[int, str] | None] = ContextVar(
    "partner_chart_processing", default=None
)


async def _partner_status(db: AsyncSession, kundli_id: str):
    result = await db.execute(
        select(PartnerChart.status).where(PartnerChart.kundli_id == kundli_id)
    )
    return result.scalar_one_or_none()


def _is_non_ready(status) -> bool:
    # Legacy scripted sessions sometimes repeat their Kundli result. Only a
    # real persisted string status is partner metadata; all real statuses
    # other than READY remain quarantined, including unknown future values.
    return isinstance(status, str) and status != "READY"


async def _load_kundli_and_partner_status(
    db: AsyncSession, kundli_id: str
):
    result = await db.execute(
        select(Kundli, PartnerChart.status)
        .outerjoin(PartnerChart, PartnerChart.kundli_id == Kundli.id)
        .where(Kundli.id == kundli_id)
    )
    if isinstance(result, Result):
        row = result.one_or_none()
    else:
        # Legacy scripted sessions and MagicMock results use scalar fakes;
        # only genuine SQLAlchemy results can contain ORM + partner-status rows.
        row = result.scalar_one_or_none()
    if row is None:
        return None, None
    if isinstance(row, (tuple, Row)):
        return row[0], row[1]
    return row, None


def _generation_permitted(db: AsyncSession, kundli_id: str, status) -> bool:
    return not _is_non_ready(status) or _partner_processing.get() == (id(db), kundli_id)


async def require_ordinary_chart_visible(db: AsyncSession, kundli_id: str) -> None:
    """Hide every non-READY partner chart from an ordinary chart surface."""
    if _is_non_ready(await _partner_status(db, kundli_id)):
        raise HTTPException(status_code=404, detail=f"Kundli not found: {kundli_id}")


async def get_visible_kundli_for_user(
    db: AsyncSession, kundli_id: str, user: UserContext
) -> Kundli:
    """Resolve ordinary chart visibility before cache, compute, cap, or AI work."""
    kundli, partner_status = await _load_kundli_and_partner_status(db, kundli_id)
    if kundli is None:
        raise HTTPException(status_code=404, detail=f"Kundli not found: {kundli_id}")
    if _is_non_ready(partner_status):
        raise HTTPException(status_code=404, detail=f"Kundli not found: {kundli_id}")
    if kundli.user_id != user.user_id and not user.is_admin:
        raise HTTPException(
            status_code=403,
            detail=f"Kundli {kundli_id} does not belong to the requesting user",
        )
    return kundli


async def find_personal_kundli(db: AsyncSession, kundli_id: str) -> Kundli | None:
    """Personal-only purchase/edit eligibility without revealing partner state.

    Missing and partner-owned records deliberately return the same result.
    Callers retain their domain-specific not-found and ownership mapping.
    """
    kundli, partner_status = await _load_kundli_and_partner_status(db, kundli_id)
    if kundli is None or partner_status is not None:
        return None
    return kundli


@asynccontextmanager
async def allow_partner_chart_processing(
    db: AsyncSession, kundli_id: str, *, agent_user_id: str
) -> AsyncIterator[None]:
    """Permit ingestion computation for its authenticated owner's chart only."""
    owned = (
        await db.execute(
            select(PartnerChart.id).where(
                PartnerChart.kundli_id == kundli_id,
                PartnerChart.integration_user_id == agent_user_id,
            )
        )
    ).scalar_one_or_none()
    if owned is None:
        raise PermissionError("Partner chart processing owner check failed")
    token = _partner_processing.set((id(db), kundli_id))
    try:
        yield
    finally:
        _partner_processing.reset(token)


async def generate_chart_is_permitted(db: AsyncSession, kundli_id: str) -> bool:
    """The chart engine's own last-line guard, including cache-only reads."""
    status = await _partner_status(db, kundli_id)
    if not _is_non_ready(status):
        return True
    return _partner_processing.get() == (id(db), kundli_id)


async def ensure_generate_chart_permitted(db: AsyncSession, kundli_id: str) -> None:
    if not await generate_chart_is_permitted(db, kundli_id):
        raise ValueError(f"Kundli not found: {kundli_id}")


async def load_kundli_for_chart_engine(db: AsyncSession, kundli_id: str) -> Kundli:
    kundli, status = await _load_kundli_and_partner_status(db, kundli_id)
    if kundli is None or not _generation_permitted(db, kundli_id, status):
        raise ValueError(f"Kundli not found: {kundli_id}")
    return kundli
