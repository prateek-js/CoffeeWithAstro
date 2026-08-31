"""
Barista Chat service (Task 31) — builds a system prompt from a kundli's
real chart summary and calls the shared AI provider, mirroring the
reference prototype's chat pattern.

Prompt construction resolves the kundli through Task 8's
chart_service.generate_chart orchestration (the same pipeline POST /chart
uses), so the assistant always reasons over real chart data: Sun, Moon and
Ascendant positions, the current Vimshottari Mahadasha/Antardasha at
"now", and the top KP significators.

The system prompt casts the model as a "coffee-shop astrologer barista"
and instructs it to reply with a JSON object {"reply": "..."} (matching
ai_provider's JSON-mode configuration). The model's JSON is parsed leniently
— if parsing fails, the raw text is served as the reply. When
GEMINI_API_KEY is unset, ai_provider returns its clearly-labeled canned
fallback, which the endpoint serves verbatim so callers can detect
degradation via ai_provider.FALLBACK_MARKER.
"""
from __future__ import annotations

import json
import logging
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy.ext.asyncio import AsyncSession

from app.services.ai_provider import generate_text
from app.services.ai_quota import check_and_consume_quota
from app.services.chart_service import generate_chart
from app.services.daily_brew_service import _current_dasha_lords

logger = logging.getLogger(__name__)

BARISTA_SYSTEM_PERSONA = (
    "You are the Barista — a warm, witty coffee-shop astrologer. You read "
    "birth charts the way you pull espresso shots: with care, a little "
    "theatre, and a personal touch. Address the customer like a regular, "
    "lean on the chart facts you've been given (never invent positions not "
    "in the data), and frame astrological insight as flavour, not fate. "
    "Keep replies conversational and under ~150 words unless the customer "
    "asks for depth. You must respond with a single JSON object of the "
    'form {"reply": "<your answer>"} and nothing else.'
)


def _find_planet(chart: Dict[str, Any], name: str) -> Optional[Dict[str, Any]]:
    return next(
        (p for p in chart.get("planets", []) if p.get("name") == name), None
    )


def _summarize_chart(chart: Dict[str, Any], now: datetime) -> str:
    """
    Render the kundli's real chart data as plain text for the system prompt.

    Includes Sun/Moon/Ascendant (sign + nakshatra), the current Vimshottari
    Mahadasha/Antardasha at ``now``, and the top KP significators (houses
    with the most strongly indicated planets first).
    """
    lines: List[str] = []

    for label, planet_name in (
        ("Sun", "Sun"),
        ("Moon", "Moon"),
        ("Ascendant", "Ascendant"),
    ):
        planet = _find_planet(chart, planet_name)
        if planet:
            lines.append(
                f"{label}: {planet.get('sign_name')} "
                f"{planet.get('degree_in_sign', 0):.2f}° "
                f"in nakshatra {planet.get('nakshatra_name')} (pada "
                f"{planet.get('pada')})"
            )
        else:
            lines.append(f"{label}: not available")

    # The chart contract (chart_service.generate_chart → compute_vimshottari_dasha)
    # carries "dashas" as a wrapper dict {"dashas": [...]}, the same shape
    # daily_brew_service unwraps below.
    dashas = (chart.get("dashas") or {}).get("dashas", [])
    mahadasha, antardasha = _current_dasha_lords(dashas, now) if dashas else (None, None)
    if mahadasha:
        lines.append(
            f"Current Vimshottari dasha: {mahadasha} Mahadasha, "
            f"{antardasha} Antardasha"
        )
    else:
        lines.append("Current Vimshottari dasha: not available")

    kp_significators = chart.get("kp_significators") or {}
    if kp_significators:
        ranked = sorted(
            kp_significators.items(), key=lambda kv: len(kv[1]), reverse=True
        )[:3]
        sig_parts = [
            f"house {house}: {', '.join(planets)}"
            for house, planets in ranked
            if planets
        ]
        if sig_parts:
            lines.append(
                "Top KP significators (strongest houses first): "
                + "; ".join(sig_parts)
            )

    return "\n".join(lines)


def build_system_prompt(chart_summary: str) -> str:
    """Combine the barista persona with the real chart summary."""
    return (
        f"{BARISTA_SYSTEM_PERSONA}\n\n"
        "Here is the customer's birth chart (computed, real data):\n"
        f"{chart_summary}\n\n"
        "Ground every reading in these facts. If asked something the chart "
        "data cannot answer, say so honestly."
    )


def _build_user_prompt(
    message: str, conversation_history: Optional[List[Dict[str, str]]]
) -> str:
    """Serialise the conversation turn (history + new message) as JSON."""
    history = [
        {"role": h["role"], "content": h["content"]}
        for h in (conversation_history or [])
        if h.get("content")
    ]
    return json.dumps(
        {"conversation_history": history, "message": message}
    )


def _parse_reply(raw_text: str) -> str:
    """
    Extract the reply string from the model's JSON-mode output, tolerating
    non-JSON (or empty) responses by serving the raw text.
    """
    if not raw_text:
        return "The Barista is momentarily out of beans — please try again."
    try:
        parsed = json.loads(raw_text)
        if isinstance(parsed, dict) and isinstance(parsed.get("reply"), str):
            return parsed["reply"]
        if isinstance(parsed, str):
            return parsed
    except (json.JSONDecodeError, ValueError):
        pass
    return raw_text


async def get_barista_reply(
    kundli_id: str,
    message: str,
    conversation_history: Optional[List[Dict[str, str]]],
    user_id: str,
    db: AsyncSession,
    now: Optional[datetime] = None,
) -> Dict[str, Any]:
    """
    Serve one Barista Chat turn for ``kundli_id`` owned by ``user_id``.

    Order of operations (per Task 31 acceptance criteria):
      1. Quota is checked and consumed BEFORE any chart resolution or AI call
         — a 402 quota_exhausted short-circuits without calling the provider.
      2. The real chart is resolved via chart_service.generate_chart.
      3. The system prompt (persona + real chart data) and user prompt
         (conversation history + message) are sent to ai_provider.generate_text.
      4. The reply plus updated quota state are returned so the client can
         render an updated counter without a second request.

    Returns a dict: {reply, free_questions_remaining, token_balance}.
    Raises ValueError("Kundli not found: ...") for a missing kundli and
    propagates HTTPException(402) from quota enforcement.

    ``now`` is injectable for deterministic dasha selection in tests
    (defaults to the current UTC time), mirroring generate_chart's
    ``transit_date`` pattern.
    """
    # Step 1: quota first — fail closed before doing any work.
    quota = await check_and_consume_quota(user_id, db)

    # Step 2: resolve the real chart (Task 8 orchestration; cached or computed).
    chart = await generate_chart(
        kundli_id=kundli_id,
        house_system="P",
        transit_date=None,
        db=db,
    )

    # Step 3: build prompts from real chart data and call the AI provider.
    if now is None:
        now = datetime.now(timezone.utc)
    chart_summary = _summarize_chart(chart, now)
    system_prompt = build_system_prompt(chart_summary)
    user_prompt = _build_user_prompt(message, conversation_history)

    raw_reply = await generate_text(system_prompt, user_prompt)
    reply = _parse_reply(raw_reply)

    return {
        "reply": reply,
        "free_questions_remaining": quota.free_questions_remaining,
        "token_balance": quota.token_balance,
    }
