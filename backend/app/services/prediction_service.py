"""
Prediction Engine service (Task 33) — combines the deterministic,
quota-free transit scan (transit_forecast) with a quota-gated AI narrative
that synthesizes the transits for the requested category.

Order of operations mirrors chat_service.get_barista_reply (Task 31):
  1. Quota is checked and consumed BEFORE any chart resolution or AI call
     (402 quota_exhausted short-circuits without calling the provider).
  2. The real chart is resolved via chart_service.generate_chart.
  3. The deterministic ingress scan runs over the next 12 months.
  4. The system prompt (persona + real chart data + real transit list) and
     the user prompt (category + optional question) go to
     ai_provider.generate_text; the reply is parsed leniently like the
     barista reply.
"""
from __future__ import annotations

import json
import logging
from datetime import date, datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy.ext.asyncio import AsyncSession

from app.services.ai_provider import generate_text
from app.ai_quota_config import FEATURE_PREDICTION
from app.services.ai_quota import check_and_consume_quota
from app.services.chart_service import generate_chart
from app.services.daily_brew_service import _current_dasha_lords
from app.services.transit_forecast import IngressEvent, find_upcoming_ingresses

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


def build_prediction_prompts(
    natal_summary: str, ingresses: List[IngressEvent]
) -> str:
    """Combine the persona, the real natal summary, and the real transit list."""
    transit_lines = [
        f"- {e.date}: {e.planet} enters {e.to_sign} (from {e.from_sign})"
        for e in ingresses
    ]
    transit_block = (
        "\n".join(transit_lines) if transit_lines else "No sign ingresses in the window."
    )
    return (
        f"{PREDICTION_SYSTEM_PERSONA}\n\n"
        "Here is the person's birth chart (computed, real data):\n"
        f"{natal_summary}\n\n"
        "Here are the upcoming sidereal transits (real ephemeris data):\n"
        f"{transit_block}\n\n"
        "Ground every prediction in these facts."
    )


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
         chart resolution or AI call.
      2. Real chart resolved via chart_service.generate_chart.
      3. Deterministic ingress scan (quota-free) over the next 12 months.
      4. AI narrative generated from real chart + transit data.

    Returns {narrative, highlights, ingresses, free_questions_remaining,
    token_balance}. Raises ValueError for a missing kundli and propagates
    HTTPException(402) from quota enforcement.
    """
    # Step 1: quota first — fail closed before doing any work. The narrative
    # is the quota-consuming portion; the transit scan itself is deterministic.
    quota = await check_and_consume_quota(user_id, db, feature=FEATURE_PREDICTION)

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

    # Step 4: build prompts from real data and call the AI provider.
    natal_summary = _summarize_natal(chart, now)
    system_prompt = build_prediction_prompts(natal_summary, ingresses)
    user_prompt = _build_user_prompt(category, question)

    raw_reply = await generate_text(system_prompt, user_prompt)
    parsed = _parse_narrative(raw_reply)

    return {
        "narrative": parsed["narrative"],
        "highlights": parsed["highlights"],
        "ingresses": ingresses,
        "free_questions_remaining": quota.free_questions_remaining,
        "token_balance": quota.token_balance,
    }
