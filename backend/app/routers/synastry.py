"""
FastAPI route handlers for the Ashta Koota (Guna Milan) synastry endpoint.

Route:
  POST /synastry — compute the 36-point Ashta Koota score between two kundlis
"""
from __future__ import annotations

import logging
from dataclasses import asdict

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.astro.synastry import compute_ashta_koota
from app.auth import UserContext, get_current_user
from app.database import get_db
from app.models.kundli import Kundli
from app.schemas.synastry import DualBlendInfo, SynastryRequest, SynastryResponse
from app.services.chart_service import generate_chart
from app.services.synastry_blend import compute_dual_blend

logger = logging.getLogger(__name__)

router = APIRouter(tags=["synastry"])

HOUSE_SYSTEM = "P"  # Moon position is identical in Placidus vs Whole Sign


@router.post("/synastry", response_model=SynastryResponse)
async def post_synastry(
    request: SynastryRequest,
    user: UserContext = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Compute the Ashta Koota (Guna Milan) compatibility between two kundlis.

    Convention: kundli_id_a is the boy/first partner, kundli_id_b is the
    girl/second partner (classical ordering; only Gana and one Vashya cell
    are asymmetric).

    Both kundlis must exist (404 otherwise) and the caller must own both
    (403 otherwise). Each Moon position is resolved through the same
    chart_service.generate_chart orchestration used by POST /chart, so the
    synastry result is consistent with each kundli's own chart page.
    """
    # Fetch both kundli rows first: existence (404) and ownership (403).
    kundlis = []
    for kundli_id in (request.kundli_id_a, request.kundli_id_b):
        result = await db.execute(select(Kundli).where(Kundli.id == kundli_id))
        kundli = result.scalar_one_or_none()
        if kundli is None:
            raise HTTPException(status_code=404, detail=f"Kundli not found: {kundli_id}")
        if kundli.user_id != user.user_id and not user.is_admin:
            raise HTTPException(
                status_code=403,
                detail=f"Kundli {kundli_id} does not belong to the requesting user",
            )
        kundlis.append(kundli)

    # Resolve each Moon through the standard chart orchestration (cached or
    # computed — identical to what POST /chart would return).
    moons = []
    suns = []
    for kundli, kundli_id in zip(kundlis, (request.kundli_id_a, request.kundli_id_b)):
        try:
            chart = await generate_chart(
                kundli_id=kundli_id,
                house_system=HOUSE_SYSTEM,
                transit_date=None,
                db=db,
            )
        except ValueError as exc:
            msg = str(exc)
            if "not found" in msg.lower():
                raise HTTPException(status_code=404, detail=msg)
            raise HTTPException(status_code=422, detail=msg)

        moon = next(
            (p for p in chart.get("planets", []) if p.get("name") == "Moon"), None
        )
        if moon is None:
            raise HTTPException(
                status_code=422,
                detail=f"Moon position not found in chart for kundli {kundli_id}",
            )
        sun = next(
            (p for p in chart.get("planets", []) if p.get("name") == "Sun"), None
        )
        moons.append(moon)
        suns.append(sun)

    moon_a, moon_b = moons
    result = compute_ashta_koota(moon_a, moon_b)

    # TASK-006: the Dual Blend — partner A's Sun picks the bean, partner B's
    # Moon picks the roast. Degraded to None if A's chart lacks a Sun so the
    # rest of the response always survives.
    dual_blend = None
    sun_a = suns[0]
    if sun_a is not None and sun_a.get("sign_name"):
        blend = compute_dual_blend(sun_a["sign_name"], moon_b["sign_name"])
        dual_blend = DualBlendInfo(**asdict(blend))

    return SynastryResponse(
        kundli_id_a=request.kundli_id_a,
        kundli_id_b=request.kundli_id_b,
        moon_a={
            "sign_name": moon_a.get("sign_name"),
            "nakshatra_name": moon_a.get("nakshatra_name"),
            "pada": moon_a.get("pada"),
        },
        moon_b={
            "sign_name": moon_b.get("sign_name"),
            "nakshatra_name": moon_b.get("nakshatra_name"),
            "pada": moon_b.get("pada"),
        },
        breakdown=result.breakdown,
        total_score=result.total_score,
        max_score=result.max_score,
        percentage=result.percentage,
        dual_blend=dual_blend,
    )
