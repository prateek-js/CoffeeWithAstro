"""
FastAPI route handler for the Yearly Report endpoint.

Route:
  POST /yearly-report — a plain-language, highlight-first report for one
  calendar year of a kundli's life, cast from the deterministic yearly
  facts (Vimshottari windows, slow-planet ingresses + segments, Sade Sati
  span, Chara Dasha + gochar, rules matches) plus a two-lens AI narrative
  (Parashari and Jaimini) with a fused synthesis.

Enforcement order (plan YR-05, refinements R4/R7):
  1. kundli must exist (404) and belong to the caller (403) — before anything.
  2. the requested year must lie within [birth year, current year + 5]
     (422) — BEFORE quota, so an out-of-range year costs nothing.
  3. quota is consumed (402 quota_exhausted) under the "yearly_report"
     feature BEFORE any chart work or AI call.
  4. EVERYTHING after quota is one refund-on-failure region (refinement
     R4): a chart that cannot supply the report's inputs (422), a rules
     failure (degrades silently, never fails the request), a degraded AI
     provider, or an unusable model reply all leave the caller charged
     only for a served report — an unserved one is refunded exactly once.
"""
from __future__ import annotations

import logging
from datetime import date, datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai_quota_config import FEATURE_YEARLY_REPORT
from app.auth import UserContext, get_current_user
from app.config import settings
from app.database import get_db
from app.models.kundli import Kundli
from app.schemas.yearly_report import (
    CharaDashaRow,
    DashaPeriod,
    GocharTrigger,
    JaiminiLens,
    ParashariLens,
    ReportIdentity,
    RuleMatch,
    SadeSatiSpan,
    Synthesis,
    TransitEvent,
    YearlyHighlight,
    YearlyReportRequest,
    YearlyReportResponse,
)
from app.services import precomputed_results, rule_service, subscription_service
from app.services.ai_cache import CachePolicy
from app.services.ai_provider import generate_text, is_ai_failure
from app.services.ai_quota import check_and_consume_quota, refund_quota
from app.services.chart_service import generate_chart
from app.services.evaluator import evaluate_rules
from app.services.prediction_service import (
    ENGINE_FREE_LITE,
    ENGINE_PREMIUM_THINKING,
    _filter_rules_for_tier,
    _rules_eval_user_context,
)
from app.services.yearly_report_service import (
    YEARLY_REPORT_SYSTEM_PROMPT,
    build_highlights,
    build_user_payload,
    build_yearly_facts,
    parse_report,
)

logger = logging.getLogger(__name__)

router = APIRouter(tags=["yearly-report"])

# How far ahead a report may look: the current year + 5.
_FUTURE_YEARS = 5


def _birth_year(kundli: Kundli) -> int:
    """Birth year from the kundli's date_of_birth (DateTime, tz-aware)."""
    value = kundli.date_of_birth
    if value is None:
        raise HTTPException(status_code=422, detail="This kundli has no birth date, so no yearly report can be cast")
    if value.tzinfo is not None:
        value = value.astimezone(timezone.utc)
    return value.year


def _validate_year(year: int, birth_year: int, now: datetime) -> None:
    if year < birth_year:
        raise HTTPException(
            status_code=422,
            detail=f"Year {year} is before this chart's birth year ({birth_year})",
        )
    if year > now.year + _FUTURE_YEARS:
        raise HTTPException(
            status_code=422,
            detail=f"Year {year} is too far ahead — reports cover up to {now.year + _FUTURE_YEARS}",
        )


@router.post("/yearly-report", response_model=YearlyReportResponse)
async def post_yearly_report(
    request: YearlyReportRequest,
    user: UserContext = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Serve one Yearly Report for a kundli the caller owns."""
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

    now = datetime.now(timezone.utc)
    _validate_year(request.year, _birth_year(kundli), now)

    # Free revisit (Phase 2A): an already-generated report for this chart
    # and year whose inputs (algorithm version, model, birth data, rules)
    # have not changed is served verbatim — no credit, no provider call.
    # Regenerate skips it by definition; a degraded stored report is treated
    # as absent so the caller gets a fresh attempt.
    if not request.regenerate:
        try:
            stored = await precomputed_results.get_yearly_result(
                db, request.kundli_id, request.year
            )
        except Exception:
            # A lookup problem must never fail the request — regenerate.
            logger.exception(
                "yearly_report: stored-report lookup failed — regenerating"
            )
            stored = None
        if stored is not None and not stored.content.get("degraded"):
            response = YearlyReportResponse(**stored.content)
            response.degraded = False
            # Refresh the quota snapshot so the UI shows current balances
            # (no consumption happened on this path).
            snapshot = await subscription_service.get_subscription(db, user.user_id)
            if snapshot is not None and not user.is_admin:
                from app.ai_quota_config import get_free_questions_limit

                response.free_questions_remaining = max(
                    0, get_free_questions_limit() - snapshot.free_questions_used
                )
                response.token_balance = snapshot.token_balance
            logger.info(
                "yearly_report: serving stored report kundli=%s year=%s",
                request.kundli_id,
                request.year,
            )
            return response

    # Quota first — fail closed before computing the chart or calling the AI.
    quota = await check_and_consume_quota(
        user.user_id, db, feature=FEATURE_YEARLY_REPORT, is_admin=user.is_admin
    )

    # ---------------------------------------------------------------
    # Refund-on-failure region: exactly one refund, whatever breaks.
    # ---------------------------------------------------------------
    refunded = False

    async def _refund_once() -> None:
        nonlocal refunded
        if not refunded:
            await refund_quota(
                user.user_id, db, feature=FEATURE_YEARLY_REPORT, is_admin=user.is_admin
            )
            refunded = True

    try:
        # Natal chart only (R5): the shared cache sentinel row; transits
        # come from the ephemeris helpers, not the chart cache.
        chart = await generate_chart(
            kundli_id=request.kundli_id,
            house_system="P",
            transit_date=None,
            db=db,
        )

        # Tier (admin callers are always premium) and tier-filtered rules
        # context; a rules failure degrades to no rules, never fails the
        # request (same discipline as prediction_service).
        if user.is_admin:
            tier = subscription_service.PREMIUM_TIER
        else:
            tier = await subscription_service.get_subscription_tier(db, user.user_id)
        try:
            eval_role = "ADMIN" if user.is_admin else "USER"
            rules = await rule_service.list_rules(
                db, _rules_eval_user_context(user.user_id, role=eval_role)
            )
            matched_rules = evaluate_rules(rules, chart)
            rules_matches = _filter_rules_for_tier(matched_rules, tier)
        except Exception:
            logger.exception(
                "yearly_report: rules-context augmentation failed — "
                "serving the report without rules matches"
            )
            rules_matches = []

        facts = build_yearly_facts(
            chart, request.year, now, rules_matches=rules_matches
        )
        highlights = build_highlights(facts)

        is_premium = tier == subscription_service.PREMIUM_TIER
        engine = ENGINE_PREMIUM_THINKING if is_premium else ENGINE_FREE_LITE
        model = (
            settings.GEMINI_PREMIUM_MODEL if is_premium else settings.GEMINI_MODEL
        )

        raw_text = await generate_text(
            YEARLY_REPORT_SYSTEM_PROMPT,
            build_user_payload(facts, highlights),
            model=model,
            cache=CachePolicy.for_user(
                FEATURE_YEARLY_REPORT,
                user.user_id,
                # Never replay an answer this very parser would call degraded.
                is_usable=lambda raw: not parse_report(raw, highlights)[1],
            ),
        )

        ai_failed = is_ai_failure(raw_text)
        narrative, parse_degraded = parse_report(raw_text, highlights)
        degraded = ai_failed or parse_degraded
        if degraded:
            # Provider degraded or nothing usable survived — the charge
            # must not stand.
            await _refund_once()

        # Merge the AI's highlight bodies onto the deterministic cards.
        response = YearlyReportResponse(
            year=request.year,
            framing=facts["framing"],
            identity=ReportIdentity(**facts["identity"]),
            highlights=[
                YearlyHighlight(
                    **{
                        **card,
                        "body": narrative["highlight_bodies"].get(card["id"]),
                    }
                )
                for card in highlights
            ],
            parashari=ParashariLens(
                periods=[DashaPeriod(**p) for p in facts["vimshottari"]["periods"]],
                transits=[TransitEvent(**e) for e in facts["transits"]],
                sade_sati=SadeSatiSpan(**facts["sade_sati"]),
                sections=[
                    {"key": s["key"], "title": s["title"], "body": s["body"]}
                    for s in narrative["parashari_sections"]
                ],
            ),
            jaimini=JaiminiLens(
                chara_dasha=[CharaDashaRow(**r) for r in facts["jaimini"]["chara_dasha"]],
                gochar=[GocharTrigger(**t) for t in facts["jaimini"]["gochar"]],
                sections=[{"key": s["key"], "title": s["title"], "body": s["body"]} for s in narrative["jaimini_sections"]],
            ),
            rules_matches=[RuleMatch(**m) for m in facts["rules_matches"]],
            synthesis=Synthesis(body=narrative["synthesis"]) if narrative["synthesis"] else None,
            degraded=degraded,
            engine=engine,
            free_questions_remaining=quota.free_questions_remaining,
            token_balance=quota.token_balance,
        )

        if not degraded:
            # A served report becomes the chart's durable result: free
            # revisits until the birth data, rules, model or algorithm
            # changes. Stored only when not degraded, so a bad generation
            # is never kept.
            await precomputed_results.store_yearly_result(
                db,
                kundli_id=request.kundli_id,
                year=request.year,
                inputs_hash=await precomputed_results.yearly_inputs_hash(db, kundli, model),
                content=response.model_dump(mode="json"),
                engine=engine,
                model=model,
            )

        return response
    except ValueError as exc:
        await _refund_once()
        raise HTTPException(status_code=422, detail=str(exc))
    except Exception:
        await _refund_once()
        logger.exception("yearly_report: unexpected failure — quota refunded")
        raise HTTPException(status_code=500, detail="The yearly report could not be generated. Please try again.")
