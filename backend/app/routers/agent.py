"""
FastAPI routes for the public agent API (TASK-053, Phases 3-4).

Every endpoint here is authenticated ONLY by agent tokens via
`get_agent_user` (app/agent_auth.py) with the endpoint's required scope.
The web/mobile token must not work here (its issuer/audience/key differ),
and agent tokens do not work on the app's own routes — that isolation is
owned by agent_auth/auth and is deliberately not touched by this module.

Routes:
  POST /agent/v1/chat                                  scope "chat"
  GET  /agent/v1/charts                                scope "charts:read"
  GET  /agent/v1/charts/{id}                           scope "charts:read"
  GET|POST /agent/v1/charts/{id}/jaimini-reading       scope "readings:read"
  GET|POST /agent/v1/charts/{id}/prediction            scope "readings:read"
  GET|POST /agent/v1/charts/{id}/transit-forecast      scope "readings:read"

The operation bodies live in `app/services/agent_tools.py` so the MCP
tools (app/routers/mcp.py) call the SAME functions — authorization,
ownership, the per-grant daily credit cap and the rate limit exist in one
place. This module only translates AgentToolError into HTTP error shapes.

Charging (Phase 4 decision): jaimini-reading and prediction consume user
AI credits, so they are charged through the SAME per-grant daily cap as
chat at their own feature rates; the transit forecast is deterministic
and consumes no user credits anywhere, so it is free of both.

Machine-readable error codes (HTTP detail JSON `{"error": code, ...}`):
  quota_exhausted  402  user's free allowance + token balance spent
  premium_required 403  kundli-scoped chat for a non-PREMIUM user
  cap_reached      429  the grant's daily credit cap is exhausted
  rate_limited     429  per-grant request rate exceeded (Retry-After)
  not_found        404  unknown chart
  forbidden        403  another user's chart
"""
from __future__ import annotations

import logging
from datetime import datetime, timedelta
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.agent_auth import (
    SCOPE_CHARTS_READ,
    SCOPE_CHAT,
    SCOPE_READINGS_READ,
    AgentContext,
    get_agent_user,
)
from app.database import get_db
from app.schemas.agent import (
    AgentChartSummary,
    AgentChatRequest,
    AgentChatResponse,
    AgentDailyCap,
)
from app.services import agent_tools, subscription_service
from app.services.agent_rate_limit import check_rate_limit
from app.services.agent_tools import AgentToolError
from app.services.agent_usage import CapState
from app.services.chat_service import PremiumRequiredError, get_barista_reply  # noqa: F401
from app.services.chart_service import generate_chart  # noqa: F401

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/agent/v1", tags=["agent"])


def _cap_state_to_schema(state: CapState) -> AgentDailyCap:
    """CapState -> API schema, with the reset time derived from the UTC day."""
    day = datetime.fromisoformat(f"{state.day}T00:00:00+00:00")
    resets_at = (day + timedelta(days=1)).strftime("%Y-%m-%dT%H:%M:%SZ")
    return AgentDailyCap(
        cap=state.cap,
        used=state.used,
        remaining=state.remaining,
        day=state.day,
        resets_at_utc=resets_at,
    )


def _enforce_rate_limit(agent: AgentContext) -> None:
    """
    Per-grant rate limit on every /agent/v1 route, checked before any DB
    or AI work. In-memory per instance (v1; see agent_rate_limit.py).
    """
    try:
        agent_tools.enforce_rate_limit(agent)
    except AgentToolError as exc:
        headers = None
        if exc.code == "rate_limited" and exc.extra:
            headers = {"Retry-After": str(max(1, exc.extra["retry_after_seconds"]))}
        raise HTTPException(status_code=exc.status, detail=exc.payload(), headers=headers) from exc


def _raise_http(exc: AgentToolError) -> HTTPException:
    """AgentToolError -> HTTPException with the stable-code detail body."""
    raise HTTPException(status_code=exc.status, detail=exc.payload()) from exc


# ---------------------------------------------------------------------------
# POST /agent/v1/chat
# ---------------------------------------------------------------------------

@router.post("/chat", response_model=AgentChatResponse)
async def post_agent_chat(
    request: AgentChatRequest,
    agent: AgentContext = Depends(get_agent_user(SCOPE_CHAT)),
    db: AsyncSession = Depends(get_db),
):
    """
    One Barista Astro AI turn for a connected agent.

    Same rules as the app's POST /ai/chat (get_barista_reply underneath):
      - generic chat (no kundli_id) is allowed under the user's normal
        quota (free questions, then token balance);
      - kundli_id chat is PREMIUM-ONLY and only for a chart the agent's
        user owns (404 missing / 403 not theirs / 403 premium_required);
      - instant mode only — "thinking" is rejected up front.

    PLUS the per-grant daily credit cap, enforced BEFORE the AI call:
    every billed question counts per the shared FEATURE_CREDIT_RATES
    whether it was paid from the free allowance or tokens. If the AI call
    fails and the user quota is refunded, the cap usage is refunded too.
    """
    _enforce_rate_limit(agent)

    if request.mode != "instant":
        raise HTTPException(
            status_code=400,
            detail={
                "error": "thinking_not_supported",
                "message": (
                    "The agent API serves instant mode only; thinking mode "
                    "is not available on /agent/v1."
                ),
            },
        )

    try:
        result = await agent_tools.ask_astrologer(
            db,
            agent,
            message=request.message,
            kundli_id=request.kundli_id,
            persona=request.persona,
            conversation_history=(
                [h.model_dump() for h in request.conversation_history]
                if request.conversation_history
                else None
            ),
            # Module-global references so the Phase 3 test patch seams
            # (app.routers.agent.get_barista_reply / .generate_chart)
            # keep working; identical to this module's own imports.
            chat_fn=get_barista_reply,
        )
    except AgentToolError as exc:
        _raise_http(exc)

    return AgentChatResponse(
        reply=result.reply,
        persona=result.persona,
        mode="instant",
        free_questions_remaining=result.free_questions_remaining,
        token_balance=result.token_balance,
        daily_cap=_cap_state_to_schema(result.cap_state),
    )


# ---------------------------------------------------------------------------
# GET /agent/v1/charts
# ---------------------------------------------------------------------------

@router.get("/charts", response_model=list[AgentChartSummary], response_model_exclude_none=True)
async def get_agent_charts(
    agent: AgentContext = Depends(get_agent_user(SCOPE_CHARTS_READ)),
    db: AsyncSession = Depends(get_db),
):
    """
    List the agent user's own kundlis — id, name, birth date and birth
    place only, the same fields the app's kundli list shows. Never
    includes another user's charts.
    """
    _enforce_rate_limit(agent)

    rows = await agent_tools.list_charts(db, agent)
    return [AgentChartSummary(**row) for row in rows]


# ---------------------------------------------------------------------------
# GET /agent/v1/charts/{kundli_id}
# ---------------------------------------------------------------------------

@router.get("/charts/{kundli_id}")
async def get_agent_chart(
    kundli_id: str,
    agent: AgentContext = Depends(get_agent_user(SCOPE_CHARTS_READ)),
    db: AsyncSession = Depends(get_db),
):
    """
    One of the agent user's own charts, via the same chart service the app
    uses (generate_chart), so output matches POST /chart's payload. 404
    for a missing kundli, 403 for another user's.
    """
    _enforce_rate_limit(agent)

    try:
        return await agent_tools.get_chart(
            db, agent, kundli_id, chart_fn=generate_chart
        )
    except AgentToolError as exc:
        _raise_http(exc)


# ---------------------------------------------------------------------------
# Readings (Phase 4) — scope "readings:read", ownership + cap in agent_tools
# ---------------------------------------------------------------------------


async def _run_reading(coro):
    """Await an agent_tools reading coroutine, mapping errors to HTTP."""
    try:
        return await coro
    except AgentToolError as exc:
        _raise_http(exc)


@router.get("/charts/{kundli_id}/jaimini-reading")
@router.post("/charts/{kundli_id}/jaimini-reading")
async def get_agent_jaimini_reading(
    kundli_id: str,
    agent: AgentContext = Depends(get_agent_user(SCOPE_READINGS_READ)),
    db: AsyncSession = Depends(get_db),
):
    """
    One Jaimini life reading for an owned chart — the same pipeline as the
    app's POST /jaimini/reading (tier picks the model). Charged through the
    per-grant daily cap at the "jaimini_reading" feature rate IN ADDITION
    to the user-level quota; refunded (both ledgers) when the chart lacks
    Jaimini inputs or the AI fails/degrades.
    """
    _enforce_rate_limit(agent)
    result = await _run_reading(
        agent_tools.jaimini_reading(db, agent, kundli_id=kundli_id)
    )
    return {
        "kundli_id": kundli_id,
        "sections": result.sections,
        "degraded": result.degraded,
        "current_dasha": result.current_dasha,
        "free_questions_remaining": result.free_questions_remaining,
        "token_balance": result.token_balance,
        "daily_cap": _cap_state_to_schema(result.cap_state),
        "charged_credits": result.cap_rate,
    }


@router.get("/charts/{kundli_id}/prediction")
@router.post("/charts/{kundli_id}/prediction")
async def get_agent_prediction(
    kundli_id: str,
    category: str = Query(..., min_length=1),
    question: Optional[str] = Query(default=None, max_length=2000),
    agent: AgentContext = Depends(get_agent_user(SCOPE_READINGS_READ)),
    db: AsyncSession = Depends(get_db),
):
    """
    One Prediction Engine report for an owned chart — the app's own
    prediction_service (tier-personalized model + rules context). Charged
    through the per-grant daily cap at the "prediction" feature rate in
    addition to the user-level quota consumed inside the service; the cap
    charge is refunded when the AI fails.
    """
    _enforce_rate_limit(agent)
    result = await _run_reading(
        agent_tools.prediction(
            db, agent, kundli_id=kundli_id, category=category, question=question
        )
    )
    return {
        "kundli_id": kundli_id,
        "category": category,
        "narrative": result.narrative,
        "highlights": result.highlights,
        "ingresses": result.ingresses,
        "engine": result.engine,
        "sade_sati": result.sade_sati,
        "free_questions_remaining": result.free_questions_remaining,
        "token_balance": result.token_balance,
        "daily_cap": _cap_state_to_schema(result.cap_state),
        "charged_credits": result.cap_rate,
    }


@router.get("/charts/{kundli_id}/transit-forecast")
@router.post("/charts/{kundli_id}/transit-forecast")
async def get_agent_transit_forecast(
    kundli_id: str,
    agent: AgentContext = Depends(get_agent_user(SCOPE_READINGS_READ)),
    db: AsyncSession = Depends(get_db),
):
    """
    The deterministic transit forecast for an owned chart: the same
    12-month ingress scan + Sade Sati analysis the app's Prediction Engine
    includes, WITHOUT the AI narrative. Consumes NO user credits anywhere
    (verified: transit_forecast.py and astro/sade_sati.py never touch the
    quota), so it is free of both the user quota and the daily cap.
    """
    _enforce_rate_limit(agent)
    result = await _run_reading(
        agent_tools.transit_forecast(db, agent, kundli_id=kundli_id)
    )
    return {
        "kundli_id": kundli_id,
        "ingresses": result.ingresses,
        "sade_sati": result.sade_sati,
    }


# ---------------------------------------------------------------------------
# GET /agent/v1/charts
# ---------------------------------------------------------------------------

@router.get("/charts", response_model=list[AgentChartSummary], response_model_exclude_none=True)
async def get_agent_charts(
    agent: AgentContext = Depends(get_agent_user(SCOPE_CHARTS_READ)),
    db: AsyncSession = Depends(get_db),
):
    """
    List the agent user's own kundlis — id, name, birth date and birth
    place only, the same fields the app's kundli list shows. Never
    includes another user's charts.
    """
    _enforce_rate_limit(agent)

    result = await db.execute(
        select(Kundli)
        .where(Kundli.user_id == agent.user_id)
        .order_by(Kundli.created_at.desc())
    )
    kundlis = result.scalars().all()
    return [
        AgentChartSummary(
            id=k.id,
            name=k.name,
            birth_date=k.date_of_birth.date().isoformat(),
            birth_place=k.place_of_birth,
        )
        for k in kundlis
    ]


# ---------------------------------------------------------------------------
# GET /agent/v1/charts/{kundli_id}
# ---------------------------------------------------------------------------

@router.get("/charts/{kundli_id}")
async def get_agent_chart(
    kundli_id: str,
    agent: AgentContext = Depends(get_agent_user(SCOPE_CHARTS_READ)),
    db: AsyncSession = Depends(get_db),
):
    """
    One of the agent user's own charts, via the same chart service the app
    uses (generate_chart), so output matches POST /chart's payload. 404
    for a missing kundli, 403 for another user's.
    """
    _enforce_rate_limit(agent)

    await _own_kundli_or_404(db, agent, kundli_id)

    try:
        chart_data = await generate_chart(
            kundli_id=kundli_id,
            house_system="P",
            transit_date=None,
            db=db,
        )
    except ValueError as exc:
        msg = str(exc)
        if "not found" in msg.lower():
            raise HTTPException(status_code=404, detail=msg)
        raise HTTPException(status_code=422, detail=msg)

    # Plain data for an external agent consumer (no encryption — that is a
    # browser DevTools protection, meaningless for a server-to-server
    # agent token the user deliberately shared their chart with).
    return chart_data
