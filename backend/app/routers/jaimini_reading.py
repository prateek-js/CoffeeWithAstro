"""
FastAPI route handler for the Jaimini AI life reading.

Route:
  POST /jaimini/reading — a per-karaka life reading (Atmakaraka ... Darakaraka)
  cast from the kundli's Jaimini layer, the running Chara Dasha and today's
  Jupiter/Saturn/Rahu/Ketu transits.

Enforcement mirrors POST /dream/interpret: the kundli must exist (404) and
belong to the caller (403) BEFORE any quota is touched; quota is then
consumed (402 quota_exhausted) with the per-feature "jaimini_reading" rate
BEFORE the chart is computed or the AI is called. A chart that cannot supply
the reading's inputs is a 422 and its quota is refunded, as is a degraded
AI response (the reading is served, flagged ``degraded``).
"""
from __future__ import annotations

import json
import logging
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai_quota_config import FEATURE_JAIMINI_READING
from app.auth import UserContext, get_current_user
from app.config import settings
from app.database import get_db
from app.models.kundli import Kundli
from app.schemas.jaimini_reading import (
    JaiminiReadingCurrentDasha,
    JaiminiReadingRequest,
    JaiminiReadingResponse,
    JaiminiReadingSection,
)
from app.services import subscription_service
from app.services.ai_cache import CachePolicy
from app.services.ai_provider import generate_text, is_ai_failure
from app.services.ai_quota import check_and_consume_quota, refund_quota
from app.services.chart_service import generate_chart
from app.services.jaimini_reading_service import (
    READING_SYSTEM_PROMPT,
    build_reading_input,
    parse_sections,
)

logger = logging.getLogger(__name__)

router = APIRouter(tags=["jaimini-reading"])


@router.post("/jaimini/reading", response_model=JaiminiReadingResponse)
async def post_jaimini_reading(
    request: JaiminiReadingRequest,
    user: UserContext = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Serve one Jaimini life reading for a kundli the caller owns."""
    result = await db.execute(select(Kundli).where(Kundli.id == request.kundli_id))
    kundli = result.scalar_one_or_none()
    if kundli is None:
        raise HTTPException(
            status_code=404, detail=f"Kundli not found: {request.kundli_id}"
        )
    if kundli.user_id != user.user_id and not user.is_admin:
        raise HTTPException(
            status_code=403,
            detail=(
                f"Kundli {request.kundli_id} does not belong to the "
                "requesting user"
            ),
        )

    # Quota first — fail closed before computing the chart or calling the AI.
    quota = await check_and_consume_quota(
        user.user_id, db, feature=FEATURE_JAIMINI_READING, is_admin=user.is_admin
    )

    now = datetime.now(timezone.utc)
    chart = await generate_chart(
        kundli_id=request.kundli_id,
        house_system="P",
        transit_date=now.date().isoformat(),
        db=db,
    )
    try:
        reading_input = build_reading_input(chart, now)
    except ValueError as exc:
        await refund_quota(
            user.user_id, db, feature=FEATURE_JAIMINI_READING, is_admin=user.is_admin
        )
        raise HTTPException(status_code=422, detail=str(exc))

    tier = (
        subscription_service.PREMIUM_TIER
        if user.is_admin
        else await subscription_service.get_subscription_tier(db, user.user_id)
    )
    model = (
        settings.GEMINI_PREMIUM_MODEL
        if tier == subscription_service.PREMIUM_TIER
        else settings.GEMINI_MODEL
    )

    raw_text = await generate_text(
        READING_SYSTEM_PROMPT,
        json.dumps(reading_input),
        model=model,
        # The prompt is built from chart data only (no free text), so any
        # user with an identical prompt would get an identical reading.
        cache=CachePolicy.shared(
            FEATURE_JAIMINI_READING,
            is_usable=lambda raw: not parse_sections(raw)[1],
        ),
    )
    if is_ai_failure(raw_text):
        # Provider degraded (canned fallback / empty) — the charge must not stand.
        await refund_quota(
            user.user_id, db, feature=FEATURE_JAIMINI_READING, is_admin=user.is_admin
        )
    sections, degraded = parse_sections(raw_text)
    if degraded and not is_ai_failure(raw_text):
        # The model answered but gave nothing usable: not a served reading either.
        await refund_quota(
            user.user_id, db, feature=FEATURE_JAIMINI_READING, is_admin=user.is_admin
        )

    return JaiminiReadingResponse(
        sections=[JaiminiReadingSection(**section) for section in sections],
        degraded=degraded,
        current_dasha=JaiminiReadingCurrentDasha(
            **reading_input["chara_dasha_timeline"]["current_dasha"]
        ),
        free_questions_remaining=quota.free_questions_remaining,
        token_balance=quota.token_balance,
    )
