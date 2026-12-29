"""
Shared agent-tool operations (TASK-053, Phase 4).

ONE module owning authorization, ownership, the per-grant daily credit cap
and the per-grant rate limit for every agent-facing reading/chat/chart
operation. BOTH surfaces call into it:

  - `app/routers/agent.py` (the REST /agent/v1 API), and
  - `app/routers/mcp.py` (the MCP tools at /mcp),

so the two can never drift. The REST endpoints translate the
`AgentToolError` raised here into their HTTP error shapes; the MCP tools
translate it into structured MCP tool errors with the same stable codes.

Charging discipline (the user decision for Phase 4): readings that consume
USER credits are ALSO charged against the SAME per-grant daily cap as chat,
at the feature's own rate (`agent_usage.feature_credit_rate(feature)`) —
the cap is a second, parallel ledger, not a replacement for the user-level
quota. The deterministic transit forecast consumes no user credits anywhere
(verified: `transit_forecast.py` and `transit_snapshot_service.py` never
touch ai_quota), so it is FREE of both the cap and quota.

Refund discipline mirrors the Phase 3 chat path: whenever the underlying
service refunds the user-level quota (AI failure / unusable chart), the
cap charge is refunded too — a failed call never burns the grant's daily
allowance.
"""
from __future__ import annotations

import logging
from dataclasses import dataclass
from typing import Any, Dict, List, Optional

from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.agent_auth import AgentContext
from app.ai_quota_config import (
    FEATURE_CHAT,
    FEATURE_JAIMINI_READING,
    FEATURE_PREDICTION,
)
from app.models.kundli import Kundli
from app.models.partner import PartnerChart
from app.services import agent_usage, subscription_service
from app.services.agent_rate_limit import check_rate_limit
from app.services.chat_service import PremiumRequiredError, get_barista_reply
from app.services.jaimini_reading_service import (
    build_reading_input,
    parse_sections,
)
from app.services.ai_cache import CachePolicy
from app.services.ai_provider import generate_text, is_ai_failure
from app.services.ai_quota import QuotaResult
from app.services.chart_service import generate_chart
from app.services.partner_charts import resolve_owned_partner_chart
from app.services.partner_submissions import PartnerSubmissionError
from app.services.prediction_service import get_prediction
from app.services.transit_forecast import find_upcoming_ingresses
from app.astro.sade_sati import compute_sade_sati_analysis
from app.config import settings

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Stable error vocabulary (same codes as the REST API's HTTP details).
# ---------------------------------------------------------------------------


@dataclass
class AgentToolError(Exception):
    """
    A failed agent operation carrying the stable machine-readable code the
    REST API puts in its HTTP error details. `status` is the HTTP status the
    REST surface maps it to (the MCP surface ignores it — MCP tool errors
    carry only the code and message).
    """

    code: str
    message: str
    status: int = 400
    extra: Optional[Dict[str, Any]] = None

    def __post_init__(self) -> None:
        super().__init__(self.message)

    def payload(self) -> Dict[str, Any]:
        """The error dict (code + message + any extra fields), no internals."""
        body: Dict[str, Any] = {"error": self.code, "message": self.message}
        if self.extra:
            body.update(self.extra)
        return body


# ---------------------------------------------------------------------------
# Rate limit + cap helpers (shared with the Phase 3 REST paths)
# ---------------------------------------------------------------------------


def enforce_rate_limit(agent: AgentContext) -> None:
    """
    Per-grant rate limit, checked before any DB or AI work. Raises
    AgentToolError("rate_limited") with retry_after_seconds in `extra`.
    """
    state = check_rate_limit(agent.grant_id)
    if not state.allowed:
        raise AgentToolError(
            code="rate_limited",
            message=(
                "Too many requests for this connected app. "
                f"Limit is {state.limit} requests per minute per app."
            ),
            status=429,
            extra={
                "limit": state.limit,
                "retry_after_seconds": state.retry_after_seconds,
            },
        )


async def daily_cap_state(db: AsyncSession, agent: AgentContext) -> agent_usage.CapState:
    """The grant's cap snapshot (cap, used, remaining, day) for responses."""
    cap = await agent_usage.resolve_daily_cap(db, agent.grant_id)
    return await agent_usage.get_cap_state(db, agent.grant_id, cap=cap)


async def _consume_cap(
    db: AsyncSession, agent: AgentContext, *, feature: str
) -> agent_usage.CapState:
    """
    Atomically bill one use of `feature` against the grant's daily cap at
    the feature's own rate. Raises AgentToolError("cap_reached") when the
    increment would exceed the cap (nothing was consumed in that case).

    Returns the PRE-charge cap state (used/remaining before this charge) so
    callers can derive the post-charge state arithmetically, exactly like
    the Phase 3 chat path does.
    """
    state = await daily_cap_state(db, agent)
    rate = agent_usage.feature_credit_rate(feature)
    admitted = await agent_usage.consume_daily_cap(
        db, agent.grant_id, rate=rate, cap=state.cap
    )
    if not admitted:
        from datetime import datetime, timedelta

        day = datetime.fromisoformat(f"{state.day}T00:00:00+00:00")
        resets_at = (day + timedelta(days=1)).strftime("%Y-%m-%dT%H:%M:%SZ")
        raise AgentToolError(
            code="cap_reached",
            message=(
                "This connected app has used all of its daily credit cap "
                f"({state.cap} credits). It resets at {resets_at} "
                "(00:00 UTC next day)."
            ),
            status=429,
            extra={
                "remaining": 0,
                "resets_at_utc": resets_at,
                "cap": state.cap,
            },
        )
    return state


async def _refund_cap(
    db: AsyncSession, agent: AgentContext, *, feature: str
) -> None:
    """Reverse one cap charge (the user-level quota was refunded)."""
    rate = agent_usage.feature_credit_rate(feature)
    await agent_usage.refund_daily_cap(db, agent.grant_id, rate=rate)


def _unpack_kundli_row(row):
    """ORM rows carry partner metadata; old scalar fakes remain compatible."""
    if hasattr(row, "id") and hasattr(row, "user_id"):
        return row, None, None
    kundli, chart_ref, partner_status = row
    return kundli, chart_ref, partner_status


async def own_kundli_or_raise(
    db: AsyncSession, agent: AgentContext, kundli_id: str
) -> Kundli:
    """Resolve an owned chart while hiding every non-ready partner record."""
    if kundli_id.startswith("cwr_"):
        try:
            partner_chart = await resolve_owned_partner_chart(db, agent, kundli_id)
        except PartnerSubmissionError:
            raise AgentToolError(
                code="not_found", message="Kundli not found", status=404
            ) from None
        kundli_id = partner_chart.kundli_id

    result = await db.execute(
        select(Kundli, PartnerChart.chart_ref, PartnerChart.status)
        .outerjoin(PartnerChart, PartnerChart.kundli_id == Kundli.id)
        .where(Kundli.id == kundli_id)
    )
    try:
        rows = result.all()
    except TypeError:
        # Legacy scripted sessions return the Kundli scalar directly.
        rows = [result.scalar_one_or_none()]
    if not rows:
        raise AgentToolError(
            code="not_found",
            message=f"Kundli not found: {kundli_id}",
            status=404,
        )
    kundli, _, partner_status = _unpack_kundli_row(rows[0])
    if partner_status is not None and partner_status != "READY":
        raise AgentToolError(
            code="not_found", message="Kundli not found", status=404
        )
    if kundli.user_id != agent.user_id:
        raise AgentToolError(
            code="forbidden",
            message=f"Kundli {kundli_id} does not belong to the requesting user",
            status=403,
        )
    return kundli


def _map_value_error(exc: ValueError) -> AgentToolError:
    """Chart-resolution ValueError -> not_found / invalid_request, same
    404/422 mapping as the app's own routes."""
    msg = str(exc)
    if "not found" in msg.lower():
        return AgentToolError(code="not_found", message=msg, status=404)
    return AgentToolError(code="invalid_request", message=msg, status=422)


def _map_quota_exhausted() -> AgentToolError:
    return AgentToolError(
        code="quota_exhausted",
        message=(
            "The user's free question allowance and token balance are "
            "exhausted. Credits are needed before this connected app can "
            "keep making AI requests."
        ),
        status=402,
    )


# ---------------------------------------------------------------------------
# Charts
# ---------------------------------------------------------------------------


async def list_charts(db: AsyncSession, agent: AgentContext) -> List[Dict[str, Any]]:
    """List personal and READY partner charts without exposing partial work."""
    result = await db.execute(
        select(Kundli, PartnerChart.chart_ref, PartnerChart.status)
        .outerjoin(PartnerChart, PartnerChart.kundli_id == Kundli.id)
        .where(Kundli.user_id == agent.user_id)
        .where(or_(PartnerChart.id.is_(None), PartnerChart.status == "READY"))
        .order_by(Kundli.created_at.desc())
    )
    charts = []
    for row in result.all():
        kundli, chart_ref, partner_status = _unpack_kundli_row(row)
        # Keep the boundary defensive even for lightweight session doubles.
        if partner_status is not None and partner_status != "READY":
            continue
        chart = {
            "id": kundli.id,
            "name": kundli.name,
            "birth_date": kundli.date_of_birth.date().isoformat(),
            "birth_place": kundli.place_of_birth,
        }
        if chart_ref is not None:
            chart["chart_ref"] = chart_ref
        charts.append(chart)
    return charts


async def get_chart(
    db: AsyncSession,
    agent: AgentContext,
    kundli_id: str,
    *,
    chart_fn=None,
) -> Dict[str, Any]:
    """
    One of the agent user's own charts via the same chart service the app
    uses (generate_chart), so output matches POST /chart's payload. Plain
    data (no payload encryption — meaningless for a server-to-server agent
    token), same as the REST GET /agent/v1/charts/{id}.

    `chart_fn` injects the chart service (default: this module's own
    import). The REST router passes its module-global reference so the
    existing Phase 3 test patch seam (`app.routers.agent.generate_chart`)
    keeps working; callers that omit it get the real service.
    """
    if chart_fn is None:
        chart_fn = generate_chart
    kundli = await own_kundli_or_raise(db, agent, kundli_id)
    try:
        return await chart_fn(
            kundli_id=kundli.id,
            house_system="P",
            transit_date=None,
            db=db,
        )
    except ValueError as exc:
        raise _map_value_error(exc) from exc


# ---------------------------------------------------------------------------
# Chat
# ---------------------------------------------------------------------------


@dataclass
class ChatResult:
    reply: str
    persona: str
    free_questions_remaining: int
    token_balance: int
    ai_failed: bool
    cap_state: agent_usage.CapState  # POST-charge state
    cap_rate: int


async def ask_astrologer(
    db: AsyncSession,
    agent: AgentContext,
    *,
    message: str,
    kundli_id: Optional[str] = None,
    persona: str = "holistic",
    conversation_history: Optional[List[Dict[str, str]]] = None,
    chat_fn=None,
) -> ChatResult:
    """
    One Barista Astro AI turn — the exact rules of the app's POST /ai/chat
    (get_barista_reply underneath) plus the per-grant daily cap:

      - generic chat (no kundli_id) under the user's normal quota;
      - kundli chat is PREMIUM-ONLY and only for an owned chart;
      - instant mode only (the REST layer rejects "thinking" before this;
        the MCP tool has no mode parameter at all).

    `chat_fn` injects the chat service (default: this module's own import).
    The REST router passes its module-global reference so the existing
    Phase 3 test patch seam (`app.routers.agent.get_barista_reply`) keeps
    working; callers that omit it get the real service.

    Raises AgentToolError with codes: not_found, forbidden,
    premium_required, quota_exhausted, cap_reached, invalid_request.
    """
    if chat_fn is None:
        chat_fn = get_barista_reply
    # Ownership first (404 before 403), then tier, then cap — an
    # unauthorized question never touches the cap tally at all.
    if kundli_id is not None:
        kundli = await own_kundli_or_raise(db, agent, kundli_id)
        kundli_id = kundli.id

    tier = await subscription_service.get_subscription_tier(db, agent.user_id)

    feature = FEATURE_CHAT  # chat rate via the shared config
    cap_state = await _consume_cap(db, agent, feature=feature)

    try:
        result = await chat_fn(
            kundli_id=kundli_id,
            message=message,
            conversation_history=conversation_history,
            user_id=agent.user_id,
            db=db,
            mode="instant",
            tier=tier,
            persona=persona,
            is_admin=False,
        )
    except PremiumRequiredError as exc:
        # The cap charge cannot stand — the question was never served.
        await _refund_cap(db, agent, feature=feature)
        raise AgentToolError(
            code="premium_required",
            message=(
                "Chatting about a specific saved birth chart is a premium "
                "feature of the user's account. The user can upgrade to "
                "PREMIUM, or the agent can use general chat (no kundli), "
                "which is free."
            ),
            status=403,
        ) from exc
    except Exception as exc:
        raised = _classify_chat_failure(exc)
        if raised is not None:
            await _refund_cap(db, agent, feature=feature)
            raise raised from exc
        raise

    ai_failed = bool(result.get("ai_failed"))
    if ai_failed:
        # get_barista_reply already refunded the user-level quota; refund
        # the cap usage too.
        await _refund_cap(db, agent, feature=feature)

    rate = agent_usage.feature_credit_rate(feature)
    after_used = cap_state.used + rate
    from app.services.agent_usage import CapState as _CapState

    final_cap = _CapState(
        cap=cap_state.cap,
        used=after_used,
        remaining=max(0, cap_state.cap - after_used),
        day=cap_state.day,
    )
    return ChatResult(
        reply=result["reply"],
        persona=result["persona"],
        free_questions_remaining=result["free_questions_remaining"],
        token_balance=result["token_balance"],
        ai_failed=ai_failed,
        cap_state=final_cap,
        cap_rate=rate,
    )


def _classify_chat_failure(exc: Exception) -> Optional[AgentToolError]:
    """
    Map get_barista_reply's failures to agent errors; None for anything
    that should propagate (a truly unexpected bug surfaces as a 500 on
    REST / a generic MCP tool error — never as a fake stable code).
    """
    from fastapi import HTTPException

    if isinstance(exc, HTTPException):
        if exc.status_code == 402:
            return _map_quota_exhausted()
        return None
    if isinstance(exc, ValueError):
        return _map_value_error(exc)
    return None


# ---------------------------------------------------------------------------
# Readings
# ---------------------------------------------------------------------------


@dataclass
class JaiminiReadingResult:
    sections: List[Dict[str, str]]
    degraded: bool
    current_dasha: Dict[str, str]
    free_questions_remaining: int
    token_balance: int
    cap_state: agent_usage.CapState  # POST-charge state
    cap_rate: int


async def jaimini_reading(
    db: AsyncSession, agent: AgentContext, *, kundli_id: str
) -> JaiminiReadingResult:
    """
    One Jaimini life reading for an owned kundli — the same pipeline as the
    app's POST /jaimini/reading (build_reading_input -> generate_text ->
    parse_sections, tier picks the model), charged through the per-grant
    cap at the "jaimini_reading" feature rate IN ADDITION to the user-level
    quota the app charges inside its router.

    Mirrors the app router's refund discipline: an unusable chart (422), a
    degraded AI response and an empty one all refund the user quota — and
    here the cap charge as well.
    """
    kundli = await own_kundli_or_raise(db, agent, kundli_id)
    kundli_id = kundli.id

    feature = FEATURE_JAIMINI_READING
    cap_state = await _consume_cap(db, agent, feature=feature)
    rate = agent_usage.feature_credit_rate(feature)

    # User-level quota (the same consumption the app's router performs).
    quota = await _consume_user_quota(db, agent, feature=feature)

    from datetime import datetime, timezone

    now = datetime.now(timezone.utc)
    try:
        chart = await generate_chart(
            kundli_id=kundli_id,
            house_system="P",
            transit_date=now.date().isoformat(),
            db=db,
        )
        reading_input = build_reading_input(chart, now)
    except ValueError as exc:
        await _refund_user_quota(db, agent, feature=feature)
        await _refund_cap(db, agent, feature=feature)
        raise _map_value_error(exc) from exc

    tier = await subscription_service.get_subscription_tier(db, agent.user_id)
    model = (
        settings.GEMINI_PREMIUM_MODEL
        if tier == subscription_service.PREMIUM_TIER
        else settings.GEMINI_MODEL
    )

    import json

    raw_text = await generate_text(
        _READING_SYSTEM_PROMPT,
        json.dumps(reading_input),
        model=model,
        cache=CachePolicy.shared(
            FEATURE_JAIMINI_READING,
            is_usable=lambda raw: not parse_sections(raw)[1],
        ),
    )
    refund = False
    if is_ai_failure(raw_text):
        refund = True
    sections, degraded = parse_sections(raw_text)
    if degraded and not is_ai_failure(raw_text):
        refund = True
    if refund:
        await _refund_user_quota(db, agent, feature=feature)
        await _refund_cap(db, agent, feature=feature)

    from app.services.agent_usage import CapState as _CapState

    final_cap = _CapState(
        cap=cap_state.cap,
        used=cap_state.used + rate,
        remaining=max(0, cap_state.cap - (cap_state.used + rate)),
        day=cap_state.day,
    )
    return JaiminiReadingResult(
        sections=sections,
        degraded=degraded,
        current_dasha=reading_input["chara_dasha_timeline"]["current_dasha"],
        free_questions_remaining=quota.free_questions_remaining,
        token_balance=quota.token_balance,
        cap_state=final_cap,
        cap_rate=rate,
    )


@dataclass
class PredictionResult:
    narrative: str
    highlights: List[str]
    ingresses: List[Dict[str, Any]]
    engine: str
    sade_sati: Optional[Dict[str, Any]]
    free_questions_remaining: int
    token_balance: int
    cap_state: agent_usage.CapState  # POST-charge state
    cap_rate: int


async def prediction(
    db: AsyncSession,
    agent: AgentContext,
    *,
    kundli_id: str,
    category: str,
    question: Optional[str] = None,
) -> PredictionResult:
    """
    One Prediction Engine report for an owned kundli — the app's own
    `prediction_service.get_prediction` (quota consumption inside the
    service, tier-personalized model + rules), charged through the
    per-grant cap at the "prediction" feature rate in addition.

    The service refunds the user quota on AI failure and now reports that
    via its `ai_failed` return key (TASK-053 Phase 4); the cap refund below
    rides on the same verdict, in lockstep.
    """
    kundli = await own_kundli_or_raise(db, agent, kundli_id)
    kundli_id = kundli.id

    feature = FEATURE_PREDICTION
    cap_state = await _consume_cap(db, agent, feature=feature)
    rate = agent_usage.feature_credit_rate(feature)

    try:
        result = await get_prediction(
            kundli_id=kundli_id,
            category=category,
            question=question,
            user_id=agent.user_id,
            db=db,
            is_admin=False,
        )
    except ValueError as exc:
        # get_prediction consumed user quota before raising (its Step 1
        # runs first) but does NOT refund on chart-resolution failure — the
        # app router maps this to 422 WITHOUT a refund. Mirror the app: cap
        # refund only (the cap charge cannot stand for a request the app
        # itself would 422), user quota stays as the app leaves it.
        await _refund_cap(db, agent, feature=feature)
        raise _map_value_error(exc) from exc

    ai_failed = bool(result.get("ai_failed"))
    if ai_failed:
        # The service already refunded the user-level quota; refund the cap.
        await _refund_cap(db, agent, feature=feature)

    from app.services.agent_usage import CapState as _CapState

    final_cap = _CapState(
        cap=cap_state.cap,
        used=cap_state.used + (0 if ai_failed else rate),
        remaining=max(
            0, cap_state.cap - (cap_state.used + (0 if ai_failed else rate))
        ),
        day=cap_state.day,
    )
    return PredictionResult(
        narrative=result["narrative"],
        highlights=result["highlights"],
        ingresses=[
            e if isinstance(e, dict) else _ingress_to_dict(e)
            for e in result["ingresses"]
        ],
        engine=result["engine"],
        sade_sati=_sade_sati_to_dict(result.get("sade_sati")),
        free_questions_remaining=result["free_questions_remaining"],
        token_balance=result["token_balance"],
        cap_state=final_cap,
        cap_rate=rate,
    )


@dataclass
class TransitForecastResult:
    """Deterministic ingress scan — consumes NO user credits, no cap."""

    ingresses: List[Dict[str, Any]]
    sade_sati: Optional[Dict[str, Any]]


async def transit_forecast(
    db: AsyncSession, agent: AgentContext, *, kundli_id: str
) -> TransitForecastResult:
    """
    The deterministic, quota-free transit forecast for an owned kundli: the
    same `find_upcoming_ingresses` 12-month scan + Sade Sati analysis the
    app's Prediction Engine includes, WITHOUT the AI narrative.

    FREE of both the user quota and the per-grant cap — verified: neither
    transit_forecast.py nor astro/sade_sati.py touches ai_quota, so there
    is no user credit consumption to mirror onto the cap.
    """
    kundli = await own_kundli_or_raise(db, agent, kundli_id)
    kundli_id = kundli.id

    try:
        chart = await generate_chart(
            kundli_id=kundli_id,
            house_system="P",
            transit_date=None,
            db=db,
        )
    except ValueError as exc:
        raise _map_value_error(exc) from exc

    from datetime import datetime, timedelta, timezone

    now = datetime.now(timezone.utc)
    from app.services.prediction_service import FORECAST_MONTHS

    from_date = now.date()
    to_date = from_date + timedelta(days=30 * FORECAST_MONTHS)
    ingresses = find_upcoming_ingresses(chart, from_date, to_date)
    sade_sati = compute_sade_sati_analysis(chart, now)

    return TransitForecastResult(
        ingresses=[_ingress_to_dict(e) for e in ingresses],
        sade_sati=_sade_sati_to_dict(sade_sati),
    )


# ---------------------------------------------------------------------------
# Credit balance (read-only; charges nothing)
# ---------------------------------------------------------------------------


@dataclass
class CreditBalanceResult:
    free_questions_remaining: int
    token_balance: int
    cap_state: agent_usage.CapState


async def get_credit_balance(
    db: AsyncSession, agent: AgentContext
) -> CreditBalanceResult:
    """
    The user's quota state + the grant's cap state. READ-ONLY: consumes no
    user quota and no cap credit, and does not count against anything but
    the per-grant rate limit.
    """
    free, tokens = await _read_user_balances(db, agent)
    cap_state = await daily_cap_state(db, agent)
    return CreditBalanceResult(
        free_questions_remaining=free,
        token_balance=tokens,
        cap_state=cap_state,
    )


# ---------------------------------------------------------------------------
# Internals
# ---------------------------------------------------------------------------

# Imported late and re-exported for parity with the app router's prompt: the
# reading prompt is a fixed product asset owned by jaimini_reading_service.
from app.services.jaimini_reading_service import READING_SYSTEM_PROMPT as _READING_SYSTEM_PROMPT  # noqa: E402


async def _consume_user_quota(
    db: AsyncSession, agent: AgentContext, *, feature: str
) -> QuotaResult:
    """Consume the user-level quota exactly like the app routers do."""
    from app.services.ai_quota import check_and_consume_quota

    try:
        return await check_and_consume_quota(
            agent.user_id, db, feature=feature, is_admin=False
        )
    except Exception as exc:
        from fastapi import HTTPException

        if isinstance(exc, HTTPException) and exc.status_code == 402:
            # Nothing was served — the cap charge cannot stand either.
            await _refund_cap(db, agent, feature=feature)
            raise _map_quota_exhausted() from exc
        raise


async def _refund_user_quota(
    db: AsyncSession, agent: AgentContext, *, feature: str
) -> None:
    from app.services.ai_quota import refund_quota

    await refund_quota(agent.user_id, db, feature=feature, is_admin=False)


async def _read_user_balances(db: AsyncSession, agent: AgentContext) -> tuple[int, int]:
    """
    The user's current (free_questions_remaining, token_balance) WITHOUT
    consuming anything — an admin user reads as the unlimited sentinel.
    """
    from app.services.ai_quota import get_free_questions_limit
    from app.services.subscription_service import get_subscription, get_user_role

    if (await get_user_role(db, agent.user_id)) == "ADMIN":
        return (999999, 999999)
    subscription = await get_subscription(db, agent.user_id)
    if subscription is None:
        # Fail closed like ai_quota: no row means no tracked allowance.
        return (0, 0)
    return (
        max(0, get_free_questions_limit() - subscription.free_questions_used),
        subscription.token_balance,
    )


def _ingress_to_dict(event: Any) -> Dict[str, Any]:
    if isinstance(event, dict):
        return event
    return {
        "planet": event.planet,
        "from_sign": event.from_sign,
        "to_sign": event.to_sign,
        "date": event.date,
        "category": event.category,
    }


def _sade_sati_to_dict(analysis: Any) -> Optional[Dict[str, Any]]:
    """SadeSatiAnalysis (pydantic or dict) -> plain dict for tool output."""
    if analysis is None:
        return None
    if isinstance(analysis, dict):
        return analysis
    dumped = analysis.model_dump(mode="json")
    # Drop the nested remedy only if it is None, keep plain data otherwise.
    return dumped
