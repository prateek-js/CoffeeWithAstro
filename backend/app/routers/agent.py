"""
FastAPI routes for the public agent API (TASK-053, Phase 3).

Every endpoint here is authenticated ONLY by agent tokens via
`get_agent_user` (app/agent_auth.py) with the endpoint's required scope.
The web/mobile token must not work here (its issuer/audience/key differ),
and agent tokens do not work on the app's own routes — that isolation is
owned by agent_auth/auth and is deliberately not touched by this module.

Routes:
  POST /agent/v1/chat                          scope "chat"
  GET  /agent/v1/charts                        scope "charts:read"
  GET  /agent/v1/charts/{id}                   scope "charts:read"

Read endpoints for readings:read (jaimini reading, prediction, transit
forecast) are intentionally NOT exposed in v1 — all three services charge
AI credits on the app side (quota consumption is inside the service
functions), so a clean "free read" would either bypass the economy or
require duplicating per-feature cap/quota plumbing; see the report for
the decision. Streaming is likewise out of v1.

Machine-readable error codes (HTTP detail JSON `{"error": code, ...}`):
  quota_exhausted  402  user's free allowance + token balance spent
  premium_required 403  kundli-scoped chat for a non-PREMIUM user
  cap_reached      429  the grant's daily credit cap is exhausted
  rate_limited     429  per-grant request rate exceeded (Retry-After)
"""
from __future__ import annotations

import logging
from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.agent_auth import (
    SCOPE_CHARTS_READ,
    SCOPE_CHAT,
    AgentContext,
    get_agent_user,
)
from app.database import get_db
from app.models.kundli import Kundli
from app.schemas.agent import (
    AgentChartSummary,
    AgentChatRequest,
    AgentChatResponse,
    AgentDailyCap,
)
from app.services import agent_usage, subscription_service
from app.services.agent_rate_limit import check_rate_limit
from app.services.chat_service import PremiumRequiredError, get_barista_reply
from app.services.chart_service import generate_chart

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/agent/v1", tags=["agent"])


def _enforce_rate_limit(agent: AgentContext) -> None:
    """
    Per-grant rate limit on every /agent/v1 route, checked before any DB
    or AI work. In-memory per instance (v1; see agent_rate_limit.py).
    """
    state = check_rate_limit(agent.grant_id)
    if not state.allowed:
        raise HTTPException(
            status_code=429,
            detail={
                "error": "rate_limited",
                "message": (
                    "Too many requests for this connected app. "
                    f"Limit is {state.limit} requests per minute per app."
                ),
                "limit": state.limit,
                "retry_after_seconds": state.retry_after_seconds,
            },
            headers={"Retry-After": str(max(1, state.retry_after_seconds))},
        )


async def _daily_cap_state(db: AsyncSession, agent: AgentContext) -> AgentDailyCap:
    """The grant's cap snapshot for responses (cap, used, remaining, reset)."""
    cap = await agent_usage.resolve_daily_cap(db, agent.grant_id)
    state = await agent_usage.get_cap_state(db, agent.grant_id, cap=cap)
    return _cap_state_to_schema(state)


def _cap_state_to_schema(state: agent_usage.CapState) -> AgentDailyCap:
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


def _cap_reached(cap_state: AgentDailyCap) -> HTTPException:
    return HTTPException(
        status_code=429,
        detail={
            "error": "cap_reached",
            "message": (
                "This connected app has used all of its daily credit cap "
                f"({cap_state.cap} credits). It resets at "
                f"{cap_state.resets_at_utc} (00:00 UTC next day)."
            ),
            "remaining": 0,
            "resets_at_utc": cap_state.resets_at_utc,
            "cap": cap_state.cap,
        },
    )


async def _own_kundli_or_404(
    db: AsyncSession, agent: AgentContext, kundli_id: str
) -> Kundli:
    """
    Resolve a kundli the agent's user owns: 404 for missing, 403 for
    another user's chart (same convention as POST /ai/chat). Agents get no
    admin bypass — an agent grant is never an admin credential.
    """
    result = await db.execute(select(Kundli).where(Kundli.id == kundli_id))
    kundli = result.scalar_one_or_none()
    if kundli is None:
        raise HTTPException(status_code=404, detail=f"Kundli not found: {kundli_id}")
    if kundli.user_id != agent.user_id:
        raise HTTPException(
            status_code=403,
            detail=f"Kundli {kundli_id} does not belong to the requesting user",
        )
    return kundli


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

    # Ownership first (same 404-before-403 convention as POST /ai/chat),
    # then the caller's tier, then the cap — so an unauthorized question
    # never touches the cap tally at all.
    if request.kundli_id is not None:
        await _own_kundli_or_404(db, agent, request.kundli_id)

    tier = await subscription_service.get_subscription_tier(db, agent.user_id)

    cap_state = await _daily_cap_state(db, agent)

    rate = agent_usage.chat_credit_rate()
    admitted = await agent_usage.consume_daily_cap(
        db, agent.grant_id, rate=rate, cap=cap_state.cap
    )
    if not admitted:
        # remaining=0 and the next UTC reset — no re-read needed; the cap
        # arithmetic plus the conditional upsert already guarantee it.
        raise _cap_reached(cap_state)

    try:
        result = await get_barista_reply(
            kundli_id=request.kundli_id,
            message=request.message,
            conversation_history=(
                [h.model_dump() for h in request.conversation_history]
                if request.conversation_history
                else None
            ),
            user_id=agent.user_id,
            db=db,
            mode="instant",
            tier=tier,
            persona=request.persona,
            is_admin=False,
        )
    except PremiumRequiredError:
        # The cap charge cannot stand — the question was never served.
        await agent_usage.refund_daily_cap(db, agent.grant_id, rate=rate)
        raise HTTPException(
            status_code=403,
            detail={
                "error": "premium_required",
                "message": (
                    "Chatting about a specific saved birth chart is a "
                    "premium feature of the user's account. The user can "
                    "upgrade to PREMIUM, or the agent can use the general "
                    "chat (no kundli_id), which is free."
                ),
            },
        )
    except HTTPException as exc:
        # get_barista_reply raises HTTPException(402, quota_exhausted) when
        # the user's allowance and balance are spent. The cap charge cannot
        # stand either — nothing was served.
        await agent_usage.refund_daily_cap(db, agent.grant_id, rate=rate)
        if exc.status_code == 402:
            raise HTTPException(
                status_code=402,
                detail={
                    "error": "quota_exhausted",
                    "message": (
                        "The user's free question allowance and token "
                        "balance are exhausted. Credits are needed before "
                        "this connected app can keep chatting."
                    ),
                },
            )
        raise
    except ValueError as exc:
        # Chart resolution inside get_barista_reply failed (bad birth data
        # etc.) — same 404/422 mapping as POST /ai/chat. The charge stands,
        # mirroring the app's behavior for a failed chart resolution.
        msg = str(exc)
        if "not found" in msg.lower():
            raise HTTPException(status_code=404, detail=msg)
        raise HTTPException(status_code=422, detail=msg)

    if result.get("ai_failed"):
        # The AI provider degraded/failed after admission; get_barista_reply
        # already refunded the user-level quota. Refund the cap usage too.
        await agent_usage.refund_daily_cap(db, agent.grant_id, rate=rate)

    # Post-charge state: one charge of `rate` landed (the upsert guarantees
    # used <= cap), so derive it arithmetically instead of re-reading — one
    # less round trip, and it can never disagree with what was admitted.
    after_used = cap_state.used + rate
    final_cap = AgentDailyCap(
        cap=cap_state.cap,
        used=after_used,
        remaining=max(0, cap_state.cap - after_used),
        day=cap_state.day,
        resets_at_utc=cap_state.resets_at_utc,
    )
    return AgentChatResponse(
        reply=result["reply"],
        persona=result["persona"],
        mode="instant",
        free_questions_remaining=result["free_questions_remaining"],
        token_balance=result["token_balance"],
        daily_cap=final_cap,
    )


# ---------------------------------------------------------------------------
# GET /agent/v1/charts
# ---------------------------------------------------------------------------

@router.get("/charts", response_model=list[AgentChartSummary])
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
