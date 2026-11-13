"""
FastAPI route handler for the AI Dream Interpreter endpoint (TASK-010,
Swapna Prasna).

Route:
  POST /dream/interpret — interprets a dream against the Yama of Night it
  occurred in. This is a *Prasna* reading cast for the dream moment
  (date/time/place) — the birth chart is optional garnish, not the frame
  (vedastro.org/AIDreamInterpreter.html convention; our TASK-010 ledger
  decision adds optional kundli enrichment on top).

Enforcement mirrors POST /coffee-reading exactly: kundli_id (when given)
must exist (404) and belong to the caller (403); quota is consumed (402
quota_exhausted) with the per-feature "dream" rate BEFORE the Yama
resolution or the AI call. Geocoding and the AI call both degrade
gracefully rather than 500ing: an unresolvable location serves a 422 (the
Yama cannot be cast without a place), but an AI failure degrades to the
canned fallback text.
"""
from __future__ import annotations

import json
import logging
from datetime import datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.astro.yama import YamaInfo, get_yama
from app.auth import UserContext, get_current_user
from app.database import get_db
from app.models.kundli import Kundli
from app.schemas.dream import (
    DreamInterpretRequest,
    DreamInterpretResponse,
    DreamYamaInfo,
)
from app.services.ai_cache import CachePolicy, requires_json_key
from app.services.ai_provider import FALLBACK_MARKER, generate_text, is_ai_failure
from app.ai_quota_config import FEATURE_DREAM
from app.services.ai_quota import check_and_consume_quota, refund_quota
from app.services.chart_service import generate_chart
from app.services.chat_service import _summarize_chart
from app.services.daily_brew_service import _current_dasha_lords
from app.services.geocoding import geocode_place
from app.services import subscription_service
from app.config import settings

logger = logging.getLogger(__name__)

router = APIRouter(tags=["dream"])

DREAM_SYSTEM_PROMPT = (
    "You are a Swapna Prasna dream interpreter in the classical Vedic "
    "tradition (Prasna Marga ch. 31). A dream is read as an omen cast at "
    "the moment it occurred: you are given the exact Yama of Night "
    "(one of the night's eight equal divisions, counted from sunset) in "
    "which the dream took place, plus the context modifiers supplied. "
    "Classical weight runs from the First Yama (just after sunset — "
    "lightly prophetic, often indigestion) toward the Fourth Yama "
    "(around midnight) and the Eighth Yama (just before sunrise) — the "
    "Yamas classical texts treat as most prophetic. Daytime dreams sit "
    "outside the Yama system entirely.\n"
    "Interpret the dream against the Yama's character and the given "
    "context flags (a dream recalled late is less reliable; one after a "
    "nightmare leans cautionary; sickness dulls omen clarity; the "
    "dreamer's role shifts the reading's stakes). If natal chart facts "
    "are given, weave them in as the dreamer's temperament — never invent "
    "positions not in the data. List at most 3 concrete omens and one "
    "gentle remedy. Frame everything as flavour, not fate.\n"
    "You must respond with a single JSON object of the form "
    '{"interpretation": "<main reading>", "omens": ["<omen 1>", ...], '
    '"remedy": "<one gentle remedy>"} and nothing else.'
)


def _yama_payload(info: YamaInfo) -> DreamYamaInfo:
    return DreamYamaInfo(
        yama_number=info.yama_number,
        yama_name=info.yama_name,
        night_start=info.night_start,
        night_end=info.night_end,
        yama_start=info.yama_start,
        yama_end=info.yama_end,
        is_daytime=info.is_daytime,
        fallback=info.fallback,
    )


def _context_modifiers(request: DreamInterpretRequest) -> List[str]:
    modifiers: List[str] = []
    if request.daytime_dream:
        modifiers.append(
            "daytime dream (nap) — outside the Yama system; read gently"
        )
    if request.recalled_late:
        modifiers.append("recalled late — omen clarity is reduced")
    if request.after_nightmare:
        modifiers.append("follows a nightmare — lean cautionary, do not amplify fear")
    if request.sick:
        modifiers.append("dreamer is unwell — body-maintenance dreams are likely")
    if request.dreamer_role == "scholar_priest":
        modifiers.append(
            "dreamer is a scholar/priest — omen readings are read as "
            "sharper and more binding"
        )
    elif request.dreamer_role == "ruler_leader":
        modifiers.append(
            "dreamer is a ruler/leader — omens concern the community they "
            "carry, not just themselves"
        )
    return modifiers


def _parse_interpretation(raw_text: str) -> dict:
    """
    Extract {"interpretation", "omens", "remedy"} from the model's
    JSON-mode output, degrading gracefully — mirrors
    routers/coffee_reading._parse_reading (FALLBACK_MARKER-aware, shape
    always holds).
    """
    if not raw_text:
        return {
            "interpretation": (
                "The dream is unreadable right now — the interpreter is "
                "momentarily away. Please try again."
            ),
            "omens": [],
            "remedy": None,
        }
    parse_text = raw_text
    is_canned_fallback = raw_text.lstrip().startswith(FALLBACK_MARKER)
    if is_canned_fallback:
        parse_text = raw_text.lstrip()[len(FALLBACK_MARKER):].lstrip()
    try:
        parsed = json.loads(parse_text)
        if isinstance(parsed, dict):
            interpretation = parsed.get("interpretation")
            if not isinstance(interpretation, str) or not interpretation:
                interpretation = raw_text
            omens_raw = parsed.get("omens")
            omens = (
                [str(o) for o in omens_raw if isinstance(o, (str, int, float))]
                if isinstance(omens_raw, list)
                else []
            )
            remedy = parsed.get("remedy")
            remedy = str(remedy) if isinstance(remedy, str) and remedy else None
            if is_canned_fallback:
                interpretation = f"{FALLBACK_MARKER}\n{interpretation}"
            return {
                "interpretation": interpretation,
                "omens": omens,
                "remedy": remedy,
            }
    except (json.JSONDecodeError, ValueError):
        pass
    return {"interpretation": raw_text, "omens": [], "remedy": None}


def _natal_enrichment(chart: dict, now: datetime) -> str:
    """Render natal Moon + current dasha from the caller's kundli chart."""
    moon = next(
        (p for p in chart.get("planets", []) if p.get("name") == "Moon"), None
    )
    dashas = (chart.get("dashas") or {}).get("dashas", [])
    mahadasha, antardasha = (
        _current_dasha_lords(dashas, now) if dashas else (None, None)
    )
    lines: List[str] = []
    if moon:
        lines.append(
            f"Natal Moon: {moon.get('sign_name')} "
            f"{moon.get('degree_in_sign', 0):.2f}° in nakshatra "
            f"{moon.get('nakshatra_name')} (pada {moon.get('pada')})"
        )
    if mahadasha:
        lines.append(
            f"Current Vimshottari dasha: {mahadasha} Mahadasha, "
            f"{antardasha} Antardasha"
        )
    return "\n".join(lines)


@router.post("/dream/interpret", response_model=DreamInterpretResponse)
async def post_dream_interpret(
    request: DreamInterpretRequest,
    user: UserContext = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Serve one Swapna Prasna dream interpretation.

    Quota is consumed first (402 short-circuits before any work). The
    dream location is geocoded to lat/lon (422 when unresolvable — the
    Yama cannot be cast without a place), then the Yama of Night is
    resolved from the ephemeris. When kundli_id is supplied it must exist
    (404) and belong to the caller (403); its natal Moon + current dasha
    are attached as enrichment. The tier-appropriate model serves the
    call (Task 46 pattern: premium → thinking model).
    """
    # Quota first — fail closed before geocoding, Yama resolution, or AI.
    quota = await check_and_consume_quota(
        user.user_id, db, feature=FEATURE_DREAM, is_admin=user.is_admin
    )

    # Geocode the dream location. A place we cannot resolve is a client
    # error (the Yama is location-dependent) — 422, not a silent fallback.
    try:
        lat, lon, display_name = await geocode_place(request.location)
    except Exception as exc:  # noqa: BLE001 — geocoding failure is a 422
        logger.info("Dream geocoding failed for %r: %s", request.location, exc)
        raise HTTPException(
            status_code=422,
            detail=f"Could not resolve dream location: {request.location!r}",
        )

    dream_utc = request.dream_datetime
    if dream_utc.tzinfo is None:
        dream_utc = dream_utc.replace(tzinfo=timezone.utc)
    yama_info = get_yama(dream_utc, lat, lon)

    # Optional kundli enrichment — same ownership checks as every other
    # kundli-bound endpoint.
    kundli_enriched = False
    natal_section = ""
    if request.kundli_id:
        result = await db.execute(
            select(Kundli).where(Kundli.id == request.kundli_id)
        )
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
        chart = await generate_chart(
            kundli_id=request.kundli_id,
            house_system="P",
            transit_date=None,
            db=db,
        )
        now = datetime.now(timezone.utc)
        natal_section = _natal_enrichment(chart, now)
        kundli_enriched = bool(natal_section)

    modifiers = _context_modifiers(request)

    system_prompt = DREAM_SYSTEM_PROMPT
    if modifiers:
        system_prompt += "\n\nContext modifiers for this dream:\n- " + "\n- ".join(
            modifiers
        )
    if natal_section:
        system_prompt += "\n\nThe dreamer's natal chart facts (computed, real data):\n" + natal_section

    user_prompt = json.dumps(
        {
            "dream_text": request.dream_text,
            "yama": {
                "number": yama_info.yama_number,
                "name": yama_info.yama_name,
                "night_start_utc": yama_info.night_start.isoformat(),
                "night_end_utc": yama_info.night_end.isoformat(),
                "is_daytime": yama_info.is_daytime,
                "fallback_clock_night": yama_info.fallback,
            },
            "location": display_name,
        }
    )

    tier = (
        "PREMIUM"
        if user.is_admin
        else await subscription_service.get_subscription_tier(db, user.user_id)
    )
    is_premium = tier == "PREMIUM"
    model = settings.GEMINI_PREMIUM_MODEL if is_premium else settings.GEMINI_MODEL

    raw_text = await generate_text(
        system_prompt,
        user_prompt,
        model=model,
        cache=CachePolicy.for_user(
            FEATURE_DREAM, user.user_id, requires_json_key("interpretation")
        ),
    )
    if is_ai_failure(raw_text):
        # Provider degraded (canned fallback / empty) — the charge must
        # not stand; refund what the quota step consumed.
        await refund_quota(
            user.user_id, db, feature=FEATURE_DREAM, is_admin=user.is_admin
        )
    parsed = _parse_interpretation(raw_text)

    return DreamInterpretResponse(
        yama=_yama_payload(yama_info),
        interpretation=parsed["interpretation"],
        omens=parsed["omens"],
        remedy=parsed["remedy"],
        kundli_enriched=kundli_enriched,
        free_questions_remaining=quota.free_questions_remaining,
        token_balance=quota.token_balance,
    )
