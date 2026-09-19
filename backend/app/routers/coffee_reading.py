"""
FastAPI route handler for the Coffee Cup Reader endpoint (Task 34).

Route:
  POST /coffee-reading — a vision-model tasseography reading for a kundli
  the caller owns, backed by ai_provider + ai_quota (Task 30).

The uploaded image is NEVER persisted: it is read into memory, forwarded
to ai_provider.generate_vision, and discarded after the response is built.
No disk writes, no DB columns, no logging of image bytes.
"""
from __future__ import annotations

import json
import logging
from datetime import datetime, timezone
from typing import List

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile

import swisseph as swe

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.astro.ephemeris import get_julian_day, get_planet_positions
from app.auth import UserContext, get_current_user
from app.database import get_db
from app.models.kundli import Kundli
from app.schemas.coffee_reading import CoffeeReadingResponse, SymbolReading
from app.services.ai_provider import FALLBACK_MARKER, generate_vision, is_ai_failure
from app.ai_quota_config import FEATURE_COFFEE_READING
from app.services.ai_quota import check_and_consume_quota, refund_quota
from app.services.chart_service import generate_chart
from app.services.chat_service import _summarize_chart

logger = logging.getLogger(__name__)

router = APIRouter(tags=["coffee-reading"])

MAX_IMAGE_BYTES = 5 * 1024 * 1024  # 5MB
ALLOWED_IMAGE_CONTENT_TYPES = {"image/jpeg", "image/png"}

TASSEOGRAPHY_SYSTEM_PROMPT = (
    "You are a tasseography reader — you interpret coffee-cup sediment "
    "patterns. You are shown a photograph of the inside of a finished cup "
    "of coffee. Identify the distinct shapes/symbols formed by the residue "
    "(e.g. a bird, a ring, a road, a heart). For each symbol, assign it to "
    "one of three concentric zones in the cup:\n"
    "  - Rim: Represents the near future, external/social influences, or quick opportunities.\n"
    "  - Body: Represents the present, active struggles, or transitionary states.\n"
    "  - Base: Represents the distant future, foundational blockages, deep desires, or root motivations.\n\n"
    "For each symbol, give a short traditional tasseography meaning, grounded where "
    "relevant in the customer's birth chart facts you are also given (never invent "
    "chart positions not in the data). Frame insight as flavour, not fate. "
    "You must respond with a single JSON object of the form "
    '{"symbols": [{"symbol": "<name>", "meaning": "<interpretation>", "zone": "Rim" | "Body" | "Base"}], '
    '"summary": "<overall reading>"} and nothing else.'
)


def _transit_summary(now: datetime) -> str:
    """
    Render the current (transit) Sun/Moon sidereal positions at ``now`` as
    plain text for the system prompt — the TASK-004 "transit synthesis"
    requirement, so the reader can weave *today's sky* into the cup reading
    rather than only the natal chart. Sun+Moon are the two bodies tasseography
    summaries lean on (outer-planet transits move too slowly to matter for a
    single sitting).

    Returns an empty string if the ephemeris call fails — degradation keeps
    the reading natal-only rather than 500ing the endpoint.
    """
    try:
        jd = get_julian_day(now, 0.0, 0.0)
        positions = get_planet_positions(jd, swe.SIDM_LAHIRI)
        by_name = {p.name: p for p in positions}
        parts: List[str] = []
        for name in ("Sun", "Moon"):
            p = by_name.get(name)
            if p:
                parts.append(
                    f"{name} transits {p.sign_name} "
                    f"{p.degree_in_sign:.2f}° in nakshatra {p.nakshatra_name}"
                )
        return "Current transits: " + "; ".join(parts) if parts else ""
    except Exception:
        logger.exception("Transit synthesis failed; serving natal-only summary")
        return ""


def _parse_reading(raw_text: str) -> dict:
    """
    Extract {"symbols": [...], "summary": str} from the model's JSON-mode
    output, degrading gracefully when parsing fails or the text is empty.

    Mirrors chat_service._parse_reply's lenient approach; the response
    shape must hold even in the degraded case (e.g. ai_provider's canned
    fallback, which already carries the marker prefix and the same shape —
    both survive verbatim here).
    """
    if not raw_text:
        return {
            "symbols": [],
            "summary": (
                "The cup is unreadable right now — the reader is momentarily "
                "out of beans. Please try again."
            ),
        }
    # The canned fallback (no GEMINI_API_KEY) prefixes the JSON payload with
    # the FALLBACK_MARKER; strip it so the canned symbols/summary still parse.
    parse_text = raw_text
    is_canned_fallback = raw_text.lstrip().startswith(FALLBACK_MARKER)
    if is_canned_fallback:
        parse_text = raw_text.lstrip()[len(FALLBACK_MARKER):].lstrip()
    try:
        parsed = json.loads(parse_text)
        if isinstance(parsed, dict):
            symbols = parsed.get("symbols")
            if not isinstance(symbols, list):
                symbols = []
            clean_symbols = []
            for entry in symbols:
                if isinstance(entry, dict) and entry.get("symbol"):
                    zone = entry.get("zone", "Body")
                    if zone not in {"Rim", "Body", "Base"}:
                        zone = "Body"
                    clean_symbols.append(
                        {
                            "symbol": str(entry["symbol"]),
                            "meaning": str(entry.get("meaning", "")),
                            "zone": zone,
                        }
                    )
            summary = parsed.get("summary")
            if not isinstance(summary, str) or not summary:
                summary = raw_text
            elif is_canned_fallback:
                # Preserve the degradation marker so callers can detect it.
                summary = f"{FALLBACK_MARKER}\n{summary}"
            return {"symbols": clean_symbols, "summary": summary}
    except (json.JSONDecodeError, ValueError):
        pass
    # Non-JSON (or partially unparseable) output: serve the raw text as the
    # summary with no symbols, so degradation stays visible to the caller.
    return {"symbols": [], "summary": raw_text}


@router.post("/coffee-reading", response_model=CoffeeReadingResponse)
async def post_coffee_reading(
    kundli_id: str = Form(...),
    image: UploadFile = File(...),
    user: UserContext = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Serve a Coffee Cup Reader reading for ``kundli_id``.

    Enforcement mirrors POST /ai/chat (Task 31) exactly: the kundli must
    exist (404 otherwise) and belong to the requesting user (403 otherwise);
    quota is consumed (402 quota_exhausted) BEFORE the chart resolution or
    the vision-model call. The image is validated (≤5MB, JPEG/PNG only) and
    forwarded to ai_provider.generate_vision entirely in-memory.
    """
    # File validation first — cheap checks before any DB work.
    if image.content_type not in ALLOWED_IMAGE_CONTENT_TYPES:
        raise HTTPException(
            status_code=422,
            detail="Image must be a JPEG or PNG file (content-type "
            f"'{image.content_type}' is not allowed)",
        )

    image_bytes = await image.read()
    if len(image_bytes) > MAX_IMAGE_BYTES:
        raise HTTPException(
            status_code=422,
            detail="Image exceeds the 5MB size limit",
        )

    result = await db.execute(select(Kundli).where(Kundli.id == kundli_id))
    kundli = result.scalar_one_or_none()
    if kundli is None:
        raise HTTPException(status_code=404, detail=f"Kundli not found: {kundli_id}")
    if kundli.user_id != user.user_id and not user.is_admin:
        raise HTTPException(
            status_code=403,
            detail=f"Kundli {kundli_id} does not belong to the requesting user",
        )

    # Quota first — fail closed before chart resolution or the AI call.
    quota = await check_and_consume_quota(
        user.user_id, db, feature=FEATURE_COFFEE_READING, is_admin=user.is_admin
    )

    chart = await generate_chart(
        kundli_id=kundli_id,
        house_system="P",
        transit_date=None,
        db=db,
    )
    chart_summary = _summarize_chart(chart, datetime.now(timezone.utc))
    transit_summary = _transit_summary(datetime.now(timezone.utc))
    sky_sections = (
        "Here is the customer's birth chart (computed, real data):\n"
        f"{chart_summary}"
        + (f"\n\n{transit_summary}" if transit_summary else "")
    )

    system_prompt = (
        f"{TASSEOGRAPHY_SYSTEM_PROMPT}\n\n"
        f"{sky_sections}\n\n"
        "Ground every reading in these birth-chart facts, and let the "
        "current transits (if given) colour the reading's timing and tone."
    )
    user_prompt = json.dumps({"kundli_id": kundli_id})

    raw_text = await generate_vision(
        system_prompt,
        user_prompt,
        image_bytes,
        image.content_type,
    )
    # The image bytes are discarded here — never written to disk, never
    # logged, and not referenced anywhere after this point.
    del image_bytes

    if is_ai_failure(raw_text):
        # Provider degraded (canned fallback / empty) — the charge must
        # not stand; refund what the quota step consumed.
        await refund_quota(
            user.user_id, db, feature=FEATURE_COFFEE_READING, is_admin=user.is_admin
        )

    parsed = _parse_reading(raw_text)
    symbols: List[SymbolReading] = [
        SymbolReading(**entry) for entry in parsed["symbols"]
    ]

    return CoffeeReadingResponse(
        kundli_id=kundli_id,
        symbols=symbols,
        summary=parsed["summary"],
        free_questions_remaining=quota.free_questions_remaining,
        token_balance=quota.token_balance,
    )
