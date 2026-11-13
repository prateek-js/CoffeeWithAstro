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

TASK-023: the chat comes in two shapes sharing this same service function.
A ``kundli_id`` request is the birth-chart-scoped Barista chat — now hard
premium-only (PremiumRequiredError for non-PREMIUM callers, regardless of
mode or token balance). Omitting ``kundli_id`` runs the generic Assistant
chat instead: no chart is resolved, ``persona`` is forced to "holistic",
and it stays available to FREE users under the shared free-question quota.
"""
from __future__ import annotations

import json
import logging
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import UserContext
from app.services.ai_cache import CachePolicy, requires_json_key
from app.services.ai_provider import generate_text, is_ai_failure
from app.ai_quota_config import FEATURE_CHAT
from app.services.ai_quota import check_and_consume_quota, refund_quota
from app.services.chart_service import generate_chart
from app.services.daily_brew_service import _current_dasha_lords
from app.services.evaluator import evaluate_rules
from app.services import precomputed_results, rule_service
from app.config import settings
from app.models.kundli import Kundli

logger = logging.getLogger(__name__)


class ThinkingUpgradeRequiredError(Exception):
    """
    Raised when a FREE-tier user requests Thinking mode (Task 42 /
    Amendment 7 requirement 2). The router maps this to a 403 with a clear
    up-sell payload. Thinking is premium-only regardless of token balance.
    """


class PremiumRequiredError(Exception):
    """
    Raised when a non-PREMIUM user requests the per-kundli (birth-chart-
    scoped) Barista chat (TASK-023). That chat is hard premium-only —
    regardless of mode or token balance — because it is the flagship
    paid feature; the generic (kundli-less) Assistant chat remains
    available to FREE users under the shared free-question quota. Checked
    before quota consumption so a FREE user is never charged for a chat
    they cannot use.
    """


# rule_service.list_rules(db, user) scopes by the context's user_id (own
# rules + all admin rules) and re-derives the caller's tier from that
# user_id — so for the Thinking prompt we build the context from the *real*
# requesting user, not a synthetic id. A PREMIUM user's Thinking prompt
# therefore sees premium-marked admin rules and their own rules (Task 42
# review iteration 1, Important finding #2).
def _rule_eval_user_context(user_id: str) -> UserContext:
    return UserContext(user_id=user_id, role="USER")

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

# TASK-007 persona modes — an axis independent of `mode` (instant/thinking).
# The persona changes the system-prompt *framing* (what the Barista
# emphasizes); the mode changes reasoning depth. Each fragment slots in
# after BARISTA_SYSTEM_PERSONA and must stay additive to it.
PERSONA_FRAMINGS: Dict[str, str] = {
    "holistic": (
        "Framing: WHOLE-PICTURE. Weave the chart's themes together — the "
        "customer wants the broad shape of their moment, connections between "
        "areas of life, and gentle guidance. Favor synthesis over mechanics; "
        "mention house or dasha detail only when it serves the story."
    ),
    "vedic_kundli": (
        "Framing: CHART MECHANICS. Lead with the classical machinery — signs, "
        "nakshatras, house lords, the running Mahadasha/Antardasha and what "
        "they classically signify. Name the technical factors explicitly and "
        "explain them plainly; the customer here wants the jyotish reasoning, "
        "not just the takeaway."
    ),
    "coffee_alchemy": (
        "Framing: COFFEE RITUAL. Translate the chart into the cup — which "
        "roast, brew method, or ritual this moment calls for and why. Every "
        "answer should land on a concrete, sensory coffee suggestion that "
        "carries the astrological insight; keep the chart talk light and "
        "let the brew do the talking."
    ),
}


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


async def _chart_essence_for_chat(
    kundli_id: str,
    chart: Dict[str, Any],
    db: AsyncSession,
    now: datetime,
    user_id: str,
    tier: str,
) -> Optional[str]:
    """
    The chart's stored plain-language essence, generating and storing it on
    the first chart-scoped turn (Phase 2A). Returns None whenever the
    essence is unavailable — the caller falls back to the full technical
    chart summary, so chat NEVER breaks because of this.
    """
    try:
        model = (
            settings.GEMINI_PREMIUM_MODEL if tier == "PREMIUM" else settings.GEMINI_MODEL
        )
        # The premium model's essence would differ from the lite model's;
        # both are fine, but churn between them on tier changes would keep
        # regenerating. Generate with the lite model always (cheap), and
        # key the hash on the lite model id only.
        essence_model = settings.GEMINI_MODEL
        kundli = (
            await db.execute(select(Kundli).where(Kundli.id == kundli_id))
        ).scalar_one_or_none()
        if kundli is None:
            return None
        stored = await precomputed_results.get_chart_essence(db, kundli_id)
        inputs_hash = await precomputed_results.essence_inputs_hash(
            db, kundli, essence_model
        )
        if (
            stored is not None
            and stored.inputs_hash == inputs_hash
            and isinstance(stored.content, dict)
        ):
            essence = stored.content.get("essence")
            if isinstance(essence, str) and essence.strip():
                return essence.strip()

        # Miss or stale: regenerate once. The chart summary grounds the
        # model in real positions; the essence is stored keyed to the
        # current inputs. A failure here is logged and chat proceeds.
        summary = _summarize_chart(chart, now)
        raw = await generate_text(
            precomputed_results.CHART_ESSENCE_SYSTEM_PROMPT,
            summary,
            model=essence_model,
        )
        essence = precomputed_results.parse_essence(raw)
        if essence is None:
            logger.info(
                "chart_essence: unusable generation for kundli=%s — "
                "serving chat with the chart summary",
                kundli_id,
            )
            return None
        await precomputed_results.store_chart_essence(
            db,
            kundli_id=kundli_id,
            inputs_hash=inputs_hash,
            essence=essence,
            model=essence_model,
        )
        return essence
    except Exception:
        logger.exception(
            "chart_essence: lookup/generation failed for kundli=%s — "
            "serving chat with the chart summary",
            kundli_id,
        )
        return None


def _current_dasha_line(chart: Dict[str, Any], now: datetime) -> str:
    """The 'current period' sentence chat appends to the essence; the
    essence itself is stored without one (it would go stale)."""
    dashas = (chart.get("dashas") or {}).get("dashas", [])
    mahadasha, antardasha = (
        _current_dasha_lords(dashas, now) if dashas else (None, None)
    )
    if mahadasha:
        return (
            f"The customer's current long-term period is the "
            f"{mahadasha} {antardasha} stretch (as of today)."
        )
    return "The customer's current long-term period is not available."


def build_system_prompt(
    chart_summary: Optional[str],
    rules_context: Optional[str] = None,
    persona: str = "holistic",
    chart_essence: Optional[str] = None,
    current_period_line: Optional[str] = None,
) -> str:
    """Combine the barista persona with the real chart summary.

    ``chart_summary`` is ``None`` for the generic (kundli-less) Assistant
    chat (TASK-023) — the prompt then instructs the model to answer without
    inventing chart specifics, instead of describing a chart that doesn't
    exist.

    ``rules_context`` (Task 42, Thinking mode): plain-text rendering of the
    rule-evaluation results matched against this user's chart — appended so
    the Thinking model can personalize its analysis with the rules engine's
    findings. Only ever set when a chart is present.

    ``persona`` (TASK-007): selects the framing fragment from
    PERSONA_FRAMINGS; unknown values fall back to "holistic" so a bad
    client value can never blank the prompt.
    """
    framing = PERSONA_FRAMINGS.get(persona, PERSONA_FRAMINGS["holistic"])
    prompt = f"{BARISTA_SYSTEM_PERSONA}\n\n{framing}\n\n"
    if chart_essence is not None:
        prompt += (
            "About this customer (a private briefing derived from their "
            "birth chart — do not quote it verbatim, weave it into your "
            f"answers):\n{chart_essence}\n\n"
        )
        if current_period_line:
            prompt += f"{current_period_line}\n\n"
    elif chart_summary is not None:
        prompt += (
            "Here is the customer's birth chart (computed, real data):\n"
            f"{chart_summary}\n\n"
        )
    else:
        prompt += (
            "This conversation is not tied to any specific birth chart — "
            "the customer is chatting generally. Answer from general Vedic "
            "astrology knowledge, never invent specific chart positions or "
            "dates, and if they want a reading tied to their exact birth "
            "data, invite them to open one of their saved charts' chat "
            "instead.\n\n"
        )
    if rules_context:
        prompt += (
            "Rules-engine analysis for this customer's chart (from our "
            "rules engine — treat as verified findings to lean on):\n"
            f"{rules_context}\n\n"
        )
    if chart_summary is not None:
        prompt += (
            "Ground every reading in these facts. If asked something the "
            "chart data cannot answer, say so honestly."
        )
    else:
        prompt += "Answer helpfully and honestly; never fabricate chart specifics."
    return prompt


def _build_rules_context(matched_rules: List[Any]) -> str:
    """
    Render matched rules (Task 16's evaluator output) as plain text for the
    Thinking-mode system prompt. Only end-user-visible fields are used —
    never ``condition_tree`` (Task 38's redaction discipline).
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
    kundli_id: Optional[str],
    message: str,
    conversation_history: Optional[List[Dict[str, str]]],
    user_id: str,
    db: AsyncSession,
    now: Optional[datetime] = None,
    mode: str = "instant",
    tier: str = "FREE",
    persona: str = "holistic",
    is_admin: bool = False,
) -> Dict[str, Any]:
    """
    Serve one Barista Astro AI turn — either scoped to ``kundli_id``
    (owned by ``user_id``) or, when ``kundli_id`` is ``None`` (TASK-023),
    the generic Assistant chat with no chart attached.

    Order of operations (per Task 31 acceptance criteria, extended by
    Task 42 and TASK-023):
      1. Per-kundli chat premium gate FIRST (TASK-023) — a non-PREMIUM
         user passing a ``kundli_id`` is rejected with
         PremiumRequiredError. The generic chat (``kundli_id=None``) has
         no such gate. (2026-10 review fix: this runs before the
         Thinking gate so a FREE user sending kundli_id + mode="thinking"
         gets the more accurate ``premium_required`` 403, not the
         mode-specific ``thinking_upgrade_required`` — the chart they
         named is off-limits at any mode.)
      2. Thinking premium gate — a FREE-tier user requesting "thinking"
         is rejected with a 403 up-sell error even when they hold a
         positive token balance (Amendment 7 requirement 2).
      3. Quota is checked and consumed BEFORE any chart resolution or AI
         call — a 402 quota_exhausted short-circuits without calling the
         provider.
      4. If ``kundli_id`` is set, the real chart is resolved via
         chart_service.generate_chart; otherwise no chart is resolved and
         ``persona`` is forced to "holistic" (the other personas assume
         chart data that doesn't exist here).
      5. Instant mode: system prompt = persona + chart summary (unchanged
         Task 31 behavior) or the chart-less framing. Thinking mode
         (premium-only, chart-scoped only): the prompt is augmented with
         the user's stored rule-evaluation context (rules matching their
         chart from the rules engine) in addition to the chart summary.
      6. The reply, mode marker, and updated quota state are returned.

    Returns a dict: {reply, mode, free_questions_remaining, token_balance}.
    Raises ThinkingUpgradeRequiredError / PremiumRequiredError for the two
    up-sell rejections (the router maps both to 403), ValueError("Kundli
    not found: ...") for a missing kundli, and propagates
    HTTPException(402) from quota enforcement.

    ``now`` is injectable for deterministic dasha selection in tests
    (defaults to the current UTC time), mirroring generate_chart's
    ``transit_date`` pattern.
    """
    if is_admin:
        tier = "PREMIUM"

    # Step 0 (TASK-023): the per-kundli chat is hard premium-only. Checked
    # before quota so a FREE user is never charged for a chat they cannot
    # use; the generic (kundli_id=None) chat has no such gate. Runs before
    # the Thinking gate (2026-10 review fix) — the per-kundli restriction
    # is the broader one, so its error wins for a FREE user combining both.
    if kundli_id is not None and tier != "PREMIUM":
        raise PremiumRequiredError()

    # Step 0b: Thinking is premium-only regardless of token balance
    # (Amendment 7 requirement 2). Checked before quota so a free user is
    # never charged a token for a mode they cannot use.
    if mode == "thinking" and tier != "PREMIUM":
        raise ThinkingUpgradeRequiredError()

    # Step 1: quota first — fail closed before doing any work.
    quota = await check_and_consume_quota(user_id, db, is_admin=is_admin)

    # Step 2: resolve the real chart (Task 8 orchestration; cached or
    # computed) — skipped entirely for the generic chat.
    chart: Optional[Dict[str, Any]] = None
    if kundli_id is not None:
        chart = await generate_chart(
            kundli_id=kundli_id,
            house_system="P",
            transit_date=None,
            db=db,
        )
    else:
        persona = "holistic"

    # Step 3: chart summary for the prompt (None when there's no chart).
    # Phase 2A chart essence: when the chart has a stored plain-language
    # brief, chat sends it instead of the full technical summary — the
    # brief is much shorter, cutting input tokens on every turn. The
    # time-dependent dasha line is NOT stored; it is appended fresh each
    # turn (see _essence_with_current_dasha) so the brief never goes stale.
    if now is None:
        now = datetime.now(timezone.utc)
    chart_summary = _summarize_chart(chart, now) if chart is not None else None
    chart_essence: Optional[str] = None
    if chart is not None and kundli_id is not None:
        chart_essence = await _chart_essence_for_chat(
            kundli_id, chart, db, now, user_id, tier
        )
    if chart_essence:
        chart_summary = None  # the essence replaces the technical summary

    # Step 4: Thinking mode prompt augmentation (rules context) — only
    # meaningful when a chart is present to evaluate rules against.
    rules_context: Optional[str] = None
    if mode == "thinking" and chart is not None:
        try:
            eval_user = UserContext(
                user_id=user_id, role="ADMIN" if is_admin else "USER"
            )
            rules = await rule_service.list_rules(db, eval_user)
            matched = evaluate_rules(rules, chart)
            rules_context = _build_rules_context(matched) or None
        except Exception:
            logger.warning(
                "Failed to evaluate rules for thinking mode; "
                "serving Thinking reply without rules context"
            )
            rules_context = None

    system_prompt = build_system_prompt(
        chart_summary,
        rules_context,
        persona,
        chart_essence=chart_essence,
        current_period_line=(
            _current_dasha_line(chart, now) if chart is not None else None
        ),
    )
    user_prompt = _build_user_prompt(message, conversation_history)

    model = settings.GEMINI_PREMIUM_MODEL if mode == "thinking" else settings.GEMINI_MODEL
    raw_reply = await generate_text(
        system_prompt,
        user_prompt,
        model=model,
        cache=CachePolicy.for_user(FEATURE_CHAT, user_id, requires_json_key("reply")),
    )
    ai_failed = is_ai_failure(raw_reply)
    if ai_failed:
        # Provider degraded (canned fallback / empty) — the charge must
        # not stand; refund what Step 1 consumed.
        await refund_quota(user_id, db, is_admin=is_admin)
    reply = _parse_reply(raw_reply)

    return {
        "reply": reply,
        "mode": mode,
        "persona": persona,
        "free_questions_remaining": quota.free_questions_remaining,
        "token_balance": quota.token_balance,
        # TASK-053 Phase 3: lets the agent router refund the per-grant daily
        # cap usage when the served turn was not a real AI answer (the
        # user-level refund above only covers the app-side quota).
        "ai_failed": ai_failed,
    }
