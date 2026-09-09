"""
Prediction Engine service (Task 33) — combines the deterministic,
quota-free transit scan (transit_forecast) with a quota-gated AI narrative
that synthesizes the transits for the requested category.

Order of operations mirrors chat_service.get_barista_reply (Task 31):
  1. Quota is checked and consumed BEFORE any chart resolution or AI call
     (402 quota_exhausted short-circuits without calling the provider).
  2. The real chart is resolved via chart_service.generate_chart.
  3. The deterministic ingress scan runs over the next 12 months.
  4. The system prompt (persona + real chart data + real transit list +
     tier-filtered rules context) and the user prompt (category + optional
     question) go to ai_provider.generate_text with the tier-appropriate
     model (Task 46: premium → GEMINI_PREMIUM_MODEL thinking model, free →
     GEMINI_MODEL instant/lite model); the reply is parsed leniently like
     the barista reply.
"""
from __future__ import annotations

import json
import logging
from datetime import date, datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import UserContext
from app.services.ai_provider import generate_text
from app.ai_quota_config import FEATURE_PREDICTION
from app.services.ai_quota import check_and_consume_quota
from app.services.chart_service import generate_chart
from app.services.daily_brew_service import _current_dasha_lords
from app.services.evaluator import evaluate_rules
from app.services import rule_service
from app.services import subscription_service
from app.services.transit_forecast import IngressEvent, find_upcoming_ingresses

from app.config import settings

logger = logging.getLogger(__name__)

PREDICTION_SYSTEM_PERSONA = (
    "You are the Prediction Engine — a precise, grounded Vedic astrologer. "
    "You synthesize real upcoming sidereal transits (Jupiter, Saturn, Rahu "
    "and Ketu sign ingresses) with a person's natal chart to produce a "
    "forecast for the requested category of life. Address the person "
    "directly, ground every claim in the transit and chart data you are "
    "given (never invent positions or dates not in the data), and frame "
    "astrological insight as guidance, not fate. Keep the narrative under "
    "~250 words. You must respond with a single JSON object of the form "
    '{"narrative": "<your reading>", "highlights": ["<point>", ...]} '
    "where highlights is a list of 3 short category-specific takeaways."
)

# Task 46: response engine markers — which model + ruleset produced the
# report. Surfaced in the API response and rendered by the web/mobile UIs.
ENGINE_PREMIUM_THINKING = "premium_thinking"
ENGINE_FREE_LITE = "free_lite"

PREMIUM_TIER = subscription_service.PREMIUM_TIER  # "PREMIUM"

# The prediction window: transits from today through the next 12 months.
FORECAST_MONTHS = 12

# Fallback highlights when the model returns no parseable highlights.
_DEFAULT_HIGHLIGHTS = ["Transit focus", "Chart context", "Timing note"]


def _category_line(category: str, question: Optional[str]) -> str:
    line = f"Requested life category: {category}."
    if question:
        line += f" The person's specific question: {question}"
    return line


def _build_user_prompt(category: str, question: Optional[str]) -> str:
    return _category_line(category, question)


def _parse_narrative(raw_text: str) -> Dict[str, Any]:
    """
    Leniently parse the model's JSON-mode output into
    {narrative, highlights}. Mirrors chat_service._parse_reply: non-JSON
    or empty responses degrade to the raw text with default highlights.
    """
    if raw_text:
        try:
            parsed = json.loads(raw_text)
            if isinstance(parsed, dict) and isinstance(parsed.get("narrative"), str):
                highlights = parsed.get("highlights")
                highlights = (
                    [str(h) for h in highlights]
                    if isinstance(highlights, list)
                    else list(_DEFAULT_HIGHLIGHTS)
                )
                return {"narrative": parsed["narrative"], "highlights": highlights}
            if isinstance(parsed, str):
                return {"narrative": parsed, "highlights": list(_DEFAULT_HIGHLIGHTS)}
        except (json.JSONDecodeError, ValueError):
            pass
    return {
        "narrative": raw_text or "The Prediction Engine is recalibrating — please try again.",
        "highlights": list(_DEFAULT_HIGHLIGHTS),
    }


def _summarize_natal(chart: Dict[str, Any], now: datetime) -> str:
    """Render the natal chart essentials for the system prompt."""
    lines: List[str] = []
    for label, planet_name in (
        ("Sun", "Sun"),
        ("Moon", "Moon"),
        ("Ascendant", "Ascendant"),
    ):
        planet = next(
            (p for p in chart.get("planets", []) if p.get("name") == planet_name),
            None,
        )
        if planet:
            lines.append(f"{label}: {planet.get('sign_name')}")
        else:
            lines.append(f"{label}: not available")

    # The dashas contract: chart["dashas"] is a wrapper dict {"dashas": [...]}.
    dashas = (chart.get("dashas") or {}).get("dashas", [])
    mahadasha, antardasha = _current_dasha_lords(dashas, now) if dashas else (None, None)
    if mahadasha:
        lines.append(
            f"Current Vimshottari dasha: {mahadasha} Mahadasha, {antardasha} Antardasha"
        )
    else:
        lines.append("Current Vimshottari dasha: not available")
    return "\n".join(lines)


def _rules_eval_user_context(user_id: str) -> UserContext:
    """
    Build the rule-evaluation context from the real requesting user (same
    discipline as chat_service's Thinking mode — Task 42 review iteration 1,
    Important #2): rule_service.list_rules scopes to the user's own rules +
    admin rules, and re-derives the caller's tier from that user_id, so
    premium-marked admin rules are excluded for FREE callers at the source.
    """
    return UserContext(user_id=user_id, role="USER")


def _filter_rules_for_tier(rules: List[Any], tier: str) -> List[Any]:
    """
    Task 46 rules gating: the prediction prompt's rules context includes
    only rules marked for the caller's tier.

    Rule.tier semantics (backend/app/models/rule.py, Task 19): "FREE" or
    "PREMIUM", defaulting to "FREE". Defined resolution for each marking:

      - tier="PREMIUM" → included only for PREMIUM users.
      - tier="FREE" → included only for FREE users (the tiers' contexts
        are symmetric — a rule marked for one tier is excluded from the
        other tier's prompt).
      - unmarked/blank/unknown values → visible to BOTH tiers. The column
        defaults to "FREE", so this applies only to legacy or hand-edited
        rows; the deliberate behavior is to include rather than silently
        drop the rule from the prompt.
    """
    normalized = (tier or "").upper()
    filtered: List[Any] = []
    for rule in rules:
        rule_tier = (getattr(rule, "tier", None) or "").strip().upper()
        if rule_tier == "PREMIUM":
            if normalized == "PREMIUM":
                filtered.append(rule)
        elif rule_tier == "FREE":
            if normalized == "FREE":
                filtered.append(rule)
        else:
            # Unmarked/unknown values resolve as visible to both tiers.
            filtered.append(rule)
    return filtered


def _build_rules_context(matched_rules: List[Any]) -> str:
    """
    Render tier-filtered matched rules as plain text for the prediction
    system prompt. Only end-user-visible fields are used — never
    ``condition_tree`` (Task 38's redaction discipline).
    """
    if not matched_rules:
        return ""
    lines = []
    for rule in matched_rules:
        strength = getattr(rule, "strength", None)
        parts = [f"- {getattr(rule, 'name', 'Unnamed rule')}"]
        if getattr(rule, "sentiment", None):
            parts.append(f"({rule.sentiment}")
            if strength is not None:
                parts.append(f", strength {strength}")
            parts.append(")")
        summary = getattr(rule, "summary", None)
        if summary:
            parts.append(f": {summary}")
        lines.append("".join(parts))
    return "\n".join(lines)


def build_prediction_prompts(
    natal_summary: str,
    ingresses: List[IngressEvent],
    rules_context: Optional[str] = None,
) -> str:
    """Combine the persona, the real natal summary, and the real transit list.

    ``rules_context`` (Task 46): plain-text rendering of the tier-filtered
    rules-engine matches — appended so the model can personalize the
    narrative with the rules engine's findings for this user's tier.
    """
    transit_lines = [
        f"- {e.date}: {e.planet} enters {e.to_sign} (from {e.from_sign})"
        for e in ingresses
    ]
    transit_block = (
        "\n".join(transit_lines) if transit_lines else "No sign ingresses in the window."
    )
    prompt = (
        f"{PREDICTION_SYSTEM_PERSONA}\n\n"
        "Here is the person's birth chart (computed, real data):\n"
        f"{natal_summary}\n\n"
        "Here are the upcoming sidereal transits (real ephemeris data):\n"
        f"{transit_block}\n\n"
    )
    if rules_context:
        prompt += (
            "Rules-engine analysis for this person's chart (from our "
            "rules engine — treat as verified findings to lean on):\n"
            f"{rules_context}\n\n"
        )
    prompt += "Ground every prediction in these facts."
    return prompt


async def get_prediction(
    kundli_id: str,
    category: str,
    question: Optional[str],
    user_id: str,
    db: AsyncSession,
    now: Optional[datetime] = None,
) -> Dict[str, Any]:
    """
    Serve one Prediction Engine call for ``kundli_id`` owned by ``user_id``.

    Order of operations (mirroring Task 31's enforcement point):
      1. Quota checked and consumed FIRST — 402 short-circuits before any
         chart resolution or AI call (Task 42's per-feature prediction
         rate governs consumption; Task 46 does not change it).
      2. Real chart resolved via chart_service.generate_chart.
      3. Deterministic ingress scan (quota-free) over the next 12 months.
      4. Tier branch (Task 46): the caller's subscription tier selects the
         Gemini model and the rules visibility for the prompt context —
           - PREMIUM → settings.GEMINI_PREMIUM_MODEL (thinking model) and
             only rules marked for premium users in the rules context.
           - FREE → settings.GEMINI_MODEL (instant/lite model) and only
             rules marked for free users (plus unmarked/legacy rows —
             see _filter_rules_for_tier).
         The tier changes model choice and rule visibility only; the
         underlying astro math (chart + transit scan) is identical.

    Returns {narrative, highlights, ingresses, engine,
    free_questions_remaining, token_balance}. Raises ValueError for a
    missing kundli and propagates HTTPException(402) from quota
    enforcement.
    """
    # Step 1: quota first — fail closed before doing any work. The narrative
    # is the quota-consuming portion; the transit scan itself is deterministic.
    quota = await check_and_consume_quota(user_id, db, feature=FEATURE_PREDICTION)

    # Resolve the caller's tier (Task 46) — no Subscription row is FREE.
    tier = await subscription_service.get_subscription_tier(db, user_id)
    is_premium = tier == PREMIUM_TIER

    # Step 2: resolve the real chart.
    chart = await generate_chart(
        kundli_id=kundli_id,
        house_system="P",
        transit_date=None,
        db=db,
    )

    # Step 3: deterministic transit scan over the next 12 months.
    if now is None:
        now = datetime.now(timezone.utc)
    from_date = now.date()
    to_date = from_date + timedelta(days=30 * FORECAST_MONTHS)
    ingresses = find_upcoming_ingresses(chart, from_date, to_date)

    # Step 4: tier-personalized prompt assembly (Task 46). Rules context is
    # tier-filtered; a rules-context failure degrades gracefully to a
    # context-less narrative (mirroring chat_service Thinking mode).
    rules_context: Optional[str] = None
    try:
        rules = await rule_service.list_rules(db, _rules_eval_user_context(user_id))
        matched_rules = evaluate_rules(rules, chart)
        rules_context = _build_rules_context(
            _filter_rules_for_tier(matched_rules, tier)
        ) or None
    except Exception:
        logger.exception(
            "prediction_service: rules-context augmentation failed — "
            "serving prediction without rules context"
        )
        rules_context = None

    # Step 5: build prompts from real data and call the AI provider with the
    # tier-appropriate model.
    natal_summary = _summarize_natal(chart, now)
    system_prompt = build_prediction_prompts(natal_summary, ingresses, rules_context)
    user_prompt = _build_user_prompt(category, question)

    engine = ENGINE_PREMIUM_THINKING if is_premium else ENGINE_FREE_LITE
    model = (
        settings.GEMINI_PREMIUM_MODEL if is_premium else settings.GEMINI_MODEL
    )
    raw_reply = await generate_text(system_prompt, user_prompt, model=model)
    parsed = _parse_narrative(raw_reply)

    sade_sati_analysis = compute_sade_sati_analysis(chart, now)

    return {
        "narrative": parsed["narrative"],
        "highlights": parsed["highlights"],
        "ingresses": ingresses,
        "engine": engine,
        "free_questions_remaining": quota.free_questions_remaining,
        "token_balance": quota.token_balance,
        "sade_sati": sade_sati_analysis,
    }


def compute_sade_sati_analysis(chart: Dict[str, Any], now: datetime) -> Dict[str, Any]:
    import swisseph as swe
    from app.astro.constants import SIGN_NAMES
    
    natal_moon = next((p for p in chart.get("planets", []) if p.get("name") == "Moon"), None)
    if not natal_moon:
        return {
            "status": "neutral",
            "phase": "Inactive",
            "house_from_moon": 0,
            "narrative": "Natal Moon position not found. Unable to calculate Sade Sati."
        }
    natal_moon_sign_index = int(natal_moon.get("sign_index", 0))
    
    # Standard Julian Day formula using swisseph.julday
    utc_dt = now.astimezone(timezone.utc)
    hour = utc_dt.hour + utc_dt.minute / 60.0 + utc_dt.second / 3600.0 + utc_dt.microsecond / 3600000000.0
    jd = swe.julday(utc_dt.year, utc_dt.month, utc_dt.day, hour)
    
    swe.set_sid_mode(swe.SIDM_LAHIRI)
    res, flags = swe.calc_ut(jd, swe.SATURN, swe.FLG_SIDEREAL)
    saturn_longitude = res[0]
    saturn_transit_sign_index = int(saturn_longitude / 30.0) % 12
    
    house_from_moon = (saturn_transit_sign_index - natal_moon_sign_index + 12) % 12 + 1
    
    moon_sign_name = SIGN_NAMES[natal_moon_sign_index]
    saturn_sign_name = SIGN_NAMES[saturn_transit_sign_index]
    
    is_sade_sati = house_from_moon in {12, 1, 2}
    is_dhaiya = house_from_moon in {4, 8}
    
    status = "neutral"
    narrative = ""
    phase = "Inactive"
    
    if is_sade_sati:
        status = "sade_sati"
        if house_from_moon == 12:
            phase = "First Phase (12th House)"
            narrative = (
                f"Saturn is transiting {saturn_sign_name}, which is the 12th house from your natal Moon in {moon_sign_name}. "
                "This marks the first phase of your 7.5-year Sade Sati cycle, initiating financial restructuring, psychological contemplation, "
                "and an inward pull."
            )
        elif house_from_moon == 1:
            phase = "Peak Phase (1st House)"
            narrative = (
                f"Saturn is transiting {saturn_sign_name}, conjuncting your natal Moon in {moon_sign_name}. "
                "This marks the peak phase of your Sade Sati, bringing high mental pressure, structural responsibilities, "
                "and profound personal and psychological transformations."
            )
        else:
            phase = "Final Phase (2nd House)"
            narrative = (
                f"Saturn is transiting {saturn_sign_name}, in the 2nd house from your natal Moon in {moon_sign_name}. "
                "This is the final phase of Sade Sati, centering focus around finances, speech, family, and completing "
                "Saturn's cycle of intense karmic testing."
            )
    elif is_dhaiya:
        status = "dhaiya"
        if house_from_moon == 4:
            phase = "Ardh-Ashtama Shani (4th House)"
            narrative = (
                f"Saturn is transiting {saturn_sign_name}, which is the 4th house from your natal Moon in {moon_sign_name}. "
                "This is the 2.5-year Dhaiya (Kantaka Shani), calling you to restructure domestic peace, maternal health, or settle assets."
            )
        else:
            phase = "Ashtama Shani (8th House)"
            narrative = (
                f"Saturn is transiting {saturn_sign_name}, which is the 8th house from your natal Moon in {moon_sign_name}. "
                "This is the 2.5-year Dhaiya (Ashtama Shani), causing sudden life changes, occult exploration, or deep spiritual detox."
            )
    else:
        narrative = (
            f"Saturn is in {saturn_sign_name}, which is the {house_from_moon}th house from your natal Moon in {moon_sign_name}. "
            "You are currently free from both Sade Sati and Dhaiya transits. Enjoy steady, structural growth."
        )
        
    return {
        "status": status,
        "phase": phase,
        "house_from_moon": house_from_moon,
        "narrative": narrative,
    }
