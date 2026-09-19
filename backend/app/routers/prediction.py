"""
FastAPI route handler for the Prediction Engine endpoint.

Route:
  POST /prediction — a transit forecast (deterministic, quota-free) plus a
  quota-gated AI narrative for a kundli the caller owns, backed by
  ai_provider + ai_quota (Task 30) and transit_forecast (Task 33).
  Task 46: tier-personalized — PREMIUM callers get the thinking model and
  premium-marked rules in the prompt context; FREE callers get the
  instant/lite model and free-marked rules. The response's ``engine``
  marker records which tier produced the report.
"""
from __future__ import annotations

import logging

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import UserContext, get_current_user
from app.database import get_db
from app.models.kundli import Kundli
from app.schemas.prediction import PredictionRequest, PredictionResponse
from app.services.prediction_service import get_prediction

logger = logging.getLogger(__name__)

router = APIRouter(tags=["prediction"])


@router.post("/prediction", response_model=PredictionResponse)
async def post_prediction(
    request: PredictionRequest,
    user: UserContext = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Serve one Prediction Engine call for ``kundli_id``.

    The kundli must exist (404 otherwise) and belong to the requesting user
    (403 otherwise), mirroring POST /ai/chat's ownership checks exactly.
    Quota is enforced (402 quota_exhausted) before the AI call — the
    deterministic transit scan is quota-free and never triggers the 402 by
    itself, but it runs after quota in the service so an exhausted caller
    pays nothing and gets no AI call. The response carries the real ingress
    list, the narrative, category highlights, the updated quota state, and
    the Task 46 ``engine`` marker ("premium_thinking" | "free_lite") that
    records which tier/model + ruleset produced the report.
    """
    result = await db.execute(select(Kundli).where(Kundli.id == request.kundli_id))
    kundli = result.scalar_one_or_none()
    if kundli is None:
        raise HTTPException(
            status_code=404, detail=f"Kundli not found: {request.kundli_id}"
        )
    if kundli.user_id != user.user_id and not user.is_admin:
        raise HTTPException(
            status_code=403,
            detail=f"Kundli {request.kundli_id} does not belong to the requesting user",
        )

    try:
        result = await get_prediction(
            kundli_id=request.kundli_id,
            category=request.category,
            question=request.question,
            user_id=user.user_id,
            db=db,
            is_admin=user.is_admin,
        )
    except ValueError as exc:
        msg = str(exc)
        if "not found" in msg.lower():
            raise HTTPException(status_code=404, detail=msg)
        raise HTTPException(status_code=422, detail=msg)

    return PredictionResponse(
        kundli_id=request.kundli_id,
        category=request.category,
        narrative=result["narrative"],
        ingresses=result["ingresses"],
        highlights=result["highlights"],
        engine=result["engine"],
        free_questions_remaining=result["free_questions_remaining"],
        token_balance=result["token_balance"],
        # TASK-005: forward the Saturn transit weather analysis (was computed
        # by the service but never attached — the response's sade_sati was
        # always null, so no client could show the dedicated card).
        sade_sati=result.get("sade_sati"),
    )
