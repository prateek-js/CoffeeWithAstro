"""
AI provider wrapper (Task 30) — shared infrastructure for Barista Chat
(Task 31), the Prediction Engine narrative (Task 33), and the Coffee Cup
Reader (Task 34).

Wraps the Google Gemini API via the `google-genai` SDK, mirroring the
reference prototype's `server.ts` pattern:
  - JSON-mode structured responses for text generation
  - Multimodal (vision) support for image analysis
  - Graceful degradation: when GEMINI_API_KEY is unset, both functions
    return a clearly-labeled deterministic canned string instead of
    raising, so local dev and CI never require a live API key.

Callers decide how to interpret the returned string (JSON parsing,
quota messaging, etc.). Degradation (no key configured, or the API call
failed) is signalled by the `FALLBACK_MARKER` prefix — callers should
check for it rather than serving canned content as if it were a real
model response. Note also that `_extract_text` may return an empty
string for a well-formed but empty Gemini response; callers must handle
"" defensively.
"""
from __future__ import annotations

import json
import logging
from typing import Optional

from app.config import settings

logger = logging.getLogger(__name__)

FALLBACK_MARKER = "[LOCAL CANNED RESPONSE — GEMINI_API_KEY not configured]"


def is_ai_failure(raw_text: str) -> bool:
    """
    True when the returned string carries no real model output: the canned
    fallback (FALLBACK_MARKER prefix — no key configured, or the API call
    failed) or an empty string (_extract_text can return "" for a
    well-formed but empty response). Callers that consume quota BEFORE the
    AI call use this to refund that quota — a degraded canned response is
    not a served question.
    """
    return not raw_text or raw_text.lstrip().startswith(FALLBACK_MARKER)

_CANNED_TEXT = (
    FALLBACK_MARKER
    + "\n"
    + json.dumps(
        {
            "fallback": True,
            "reply": "The Barista is still calibrating the espresso machine "
            "(no AI provider configured). Try again later.",
        }
    )
)

_CANNED_VISION = (
    FALLBACK_MARKER
    + "\n"
    + json.dumps(
        {
            "fallback": True,
            "symbols": [{"symbol": "unrecognized residue", "meaning": "pending analysis", "zone": "Body"}],
            "summary": "Vision analysis unavailable locally (no AI provider configured).",
        }
    )
)

_client = None


def _get_client():
    """Lazily create the Gemini client; returns None when no key is set."""
    global _client
    if not settings.GEMINI_API_KEY:
        return None
    if _client is None:
        from google import genai

        _client = genai.Client(api_key=settings.GEMINI_API_KEY)
    return _client


def _extract_text(response) -> str:
    """Pull the text payload out of a Gemini response, tolerating odd shapes."""
    if response is None:
        return ""
    text = getattr(response, "text", None)
    if text:
        return text
    # Fall back to iterating candidates/parts for safety across SDK versions.
    for candidate in getattr(response, "candidates", None) or []:
        content = getattr(candidate, "content", None)
        for part in getattr(content, "parts", None) or []:
            part_text = getattr(part, "text", None)
            if part_text:
                return part_text
    return ""


async def generate_text(
    system_prompt: str,
    user_prompt: str,
    model: Optional[str] = None,
) -> str:
    """
    Generate a structured (JSON-mode) text completion.

    ``model`` (Task 46): optional override of the default
    ``settings.GEMINI_MODEL`` — the prediction service passes the premium
    thinking model for PREMIUM-tier users and the default flash model for
    FREE-tier users. All other callers are unchanged (default None).

    Returns the model's text, or the deterministic canned fallback when
    GEMINI_API_KEY is unset (or the API call fails — failures are logged
    and degraded rather than raised, mirroring server.ts).
    """
    client = _get_client()
    if client is None:
        logger.info("ai_provider: no GEMINI_API_KEY set — returning canned fallback")
        return _CANNED_TEXT

    try:
        response = await client.aio.models.generate_content(
            model=model or settings.GEMINI_MODEL,
            contents=user_prompt,
            config={
                "system_instruction": system_prompt,
                "response_mime_type": "application/json",
            },
        )
        return _extract_text(response)
    except Exception:
        logger.exception("ai_provider: generate_text call failed — falling back")
        return _CANNED_TEXT


async def generate_vision(
    system_prompt: str,
    user_prompt: str,
    image_bytes: bytes,
    mime_type: str,
) -> str:
    """
    Generate a vision (multimodal) completion over the given image bytes.

    Same graceful-degradation contract as generate_text. The image is
    never persisted — it lives in memory only for the duration of the call.
    """
    client = _get_client()
    if client is None:
        logger.info("ai_provider: no GEMINI_API_KEY set — returning canned vision fallback")
        return _CANNED_VISION

    try:
        from google.genai import types

        image_part = types.Part.from_bytes(data=image_bytes, mime_type=mime_type)
        response = await client.aio.models.generate_content(
            model=settings.GEMINI_MODEL,
            contents=[user_prompt, image_part],
            config={
                "system_instruction": system_prompt,
                "response_mime_type": "application/json",
            },
        )
        return _extract_text(response)
    except Exception:
        logger.exception("ai_provider: generate_vision call failed — falling back")
        return _CANNED_VISION
