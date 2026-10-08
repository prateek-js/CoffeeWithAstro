"""
FastAPI route for the dual-lens transit snapshot.

Routes:
  GET /transit-snapshot/{kundli_id} — planetary transits at one instant,
  mapped to houses from both the natal Lagna and the natal Moon, with
  Ashtakavarga score, Vedha, Dasha role and lens-conflict codes per planet.

The response is AES-GCM encrypted like the chart endpoints because the
baselines are derived from the kundli's birth data.
"""
from __future__ import annotations

import time
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import UserContext, get_current_user
from app.database import get_db
from app.models.kundli import Kundli
from app.services.payload_crypto import encrypt_payload
from app.services.transit_snapshot_service import get_transit_snapshot

router = APIRouter(tags=["transit_snapshot"])

# Unix seconds for 1900-01-01 and 2200-01-01 UTC.
MIN_TIMESTAMP = -2_208_988_800
MAX_TIMESTAMP = 7_258_118_400


@router.get("/transit-snapshot/{kundli_id}")
async def get_transit_snapshot_endpoint(
    kundli_id: str,
    timestamp: Optional[int] = Query(default=None, ge=MIN_TIMESTAMP, le=MAX_TIMESTAMP),
    house_system: str = Query(default="P", pattern="^[PW]$"),
    user: UserContext = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Returns 404 if the kundli does not exist, 403 if it belongs to another
    user, 422 for a non-integer / out-of-range (1900-2200) timestamp.
    """
    result = await db.execute(select(Kundli).where(Kundli.id == kundli_id))
    kundli = result.scalar_one_or_none()
    if kundli is None:
        raise HTTPException(status_code=404, detail=f"Kundli not found: {kundli_id}")
    if kundli.user_id != user.user_id and not user.is_admin:
        raise HTTPException(
            status_code=403,
            detail=f"Kundli {kundli_id} does not belong to the requesting user",
        )

    ts = int(time.time()) if timestamp is None else timestamp

    try:
        snapshot = await get_transit_snapshot(kundli_id, house_system, ts, db)
    except ValueError as exc:
        msg = str(exc)
        if "not found" in msg.lower():
            raise HTTPException(status_code=404, detail=msg)
        raise HTTPException(status_code=422, detail=msg)

    blob = encrypt_payload(
        snapshot.model_dump(mode="json"), aad=kundli_id.encode("utf-8")
    )
    return Response(content=blob, media_type="application/octet-stream")
