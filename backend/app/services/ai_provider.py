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

Failure visibility (Gemini key integration, 2026-11-12): every failed
call is classified into a small reason vocabulary (``FAILURE_REASONS``)
and recorded — one structured log line plus in-process counters and a
last-outcome snapshot exposed read-only by the admin
``GET /admin/ai-status`` endpoint (app/routers/admin.py). The reasons
make a retired model id, a revoked key and a rate limit distinguishable
instead of all reading as "no key". The returned-string contract is
UNCHANGED by this: the canned fallback, FALLBACK_MARKER and
``is_ai_failure`` behave exactly as before. Counters are per-process
(they reset on restart; multiple workers each keep their own), which is
accepted for a first version — the endpoint documents this.
"""
from __future__ import annotations

import json
import logging
from datetime import datetime, timezone
from threading import Lock
from typing import Any, Dict, Optional

from app import ai_cache_config
from app.config import settings
from app.services import ai_cache
from app.services.ai_cache import CachePolicy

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


# ---------------------------------------------------------------------------
# Failure classification + in-process observability (Gemini Step 1.3)
#
# The canned-fallback contract above is load-bearing for six features and
# their quota refunds, so failures keep returning the canned string. What
# was missing is any way to tell WHY: a missing key, a revoked key, a
# retired model id, a 429 and a safety block all looked identical. These
# helpers classify each failure once, log it as one structured line, and
# keep counters/last-outcome for the admin ai-status endpoint.
# ---------------------------------------------------------------------------

# The closed vocabulary the admin endpoint reports. Kept coarse so it is
# stable across google-genai SDK versions (their exception types are not
# versioned API).
FAILURE_REASONS = ("no_key", "auth", "model_not_found", "rate_limited", "blocked", "other")

# Substrings (lowercased) mapped to a reason, checked in order. Matched
# against str(exc) because the SDK's exception types vary by version and
# transport; substring matching is the version-tolerant choice.
_REASON_MARKERS: tuple[tuple[str, str], ...] = (
    # PermissionDenied / 403 / API key invalid|not authorized / key expired
    ("api key not valid", "auth"),
    ("api_key_invalid", "auth"),
    ("permission denied", "auth"),
    ("unauthenticated", "auth"),
    ("unauthorized", "auth"),
    ("401", "auth"),
    ("403", "auth"),
    # NotFound / 404 for the model id (deprecated/retired ids land here)
    ("not found", "model_not_found"),
    ("404", "model_not_found"),
    ("is not supported", "model_not_found"),
    ("not supported for", "model_not_found"),
    # ResourceExhausted / 429
    ("resource_exhausted", "rate_limited"),
    ("resource exhausted", "rate_limited"),
    ("has been exhausted", "rate_limited"),
    ("quota exceeded", "rate_limited"),
    ("rate limit", "rate_limited"),
    ("429", "rate_limited"),
    # Safety / content blocking
    ("safety", "blocked"),
    ("blocked", "blocked"),
    ("recitation", "blocked"),
    ("prohibited", "blocked"),
)


def classify_failure(exc: BaseException | None, *, no_key: bool = False) -> str:
    """
    Map one provider failure to a reason from ``FAILURE_REASONS``.

    ``no_key=True`` short-circuits to ``"no_key"`` (the missing-key path
    never has an exception). Never raises; anything unrecognized (or a
    str(exc) that matches nothing) is ``"other"``.
    """
    if no_key:
        return "no_key"
    if exc is None:
        return "other"
    text = str(exc).lower()
    for marker, reason in _REASON_MARKERS:
        if marker in text:
            return reason
    return "other"


class _FailureLedger:
    """
    In-process counters and last outcome for the admin ai-status endpoint.

    Deliberately per-process (resets on restart; one copy per uvicorn
    worker) — accepted for this version; the endpoint says so. A lock
    guards increments because uvicorn's loop runs async calls from many
    tasks, and datetime.now() + dict writes are not atomic enough to be
    race-free in theory.
    """

    def __init__(self) -> None:
        self._lock = Lock()
        self.counts: Dict[str, int] = {reason: 0 for reason in FAILURE_REASONS}
        self.successes = 0
        self.last_success_at: Optional[str] = None
        self.last_failure_reason: Optional[str] = None
        self.last_failure_at: Optional[str] = None
        self.last_failure_detail: Optional[str] = None

    def record_success(self) -> None:
        with self._lock:
            self.successes += 1
            self.last_success_at = datetime.now(timezone.utc).isoformat()

    def record_failure(self, reason: str, detail: Optional[str] = None) -> None:
        if reason not in self.counts:
            reason = "other"
        with self._lock:
            self.counts[reason] += 1
            self.last_failure_reason = reason
            self.last_failure_at = datetime.now(timezone.utc).isoformat()
            # Truncate: the endpoint must never leak prompt/response bodies,
            # only enough of the error to act on.
            self.last_failure_detail = (detail or "")[:200] or None

    def snapshot(self) -> Dict[str, Any]:
        with self._lock:
            return {
                "counts": dict(self.counts),
                "successes": self.successes,
                "last_success_at": self.last_success_at,
                "last_failure": (
                    {
                        "reason": self.last_failure_reason,
                        "at": self.last_failure_at,
                        "detail": self.last_failure_detail,
                    }
                    if self.last_failure_reason
                    else None
                ),
            }


_failure_ledger = _FailureLedger()


def _log_and_record_failure(operation: str, exc: BaseException | None, *, no_key: bool = False) -> str:
    """Classify, emit one structured log line, record in the ledger, and
    return the reason (so the caller can log it in its own context)."""
    reason = classify_failure(exc, no_key=no_key)
    detail = None if exc is None else f"{type(exc).__name__}: {exc}"
    logger.error(
        "ai_provider_failure operation=%s reason=%s detail=%s",
        operation,
        reason,
        detail,
    )
    _failure_ledger.record_failure(reason, detail)
    return reason


def get_ai_status() -> Dict[str, Any]:
    """
    Read-only snapshot for the admin ai-status endpoint: whether a key is
    configured (boolean only — never any key material), the configured
    model ids, and the failure ledger. Safe to call at any time.
    """
    return {
        "key_configured": bool(settings.GEMINI_API_KEY),
        "models": {
            "free": settings.GEMINI_MODEL,
            "premium": settings.GEMINI_PREMIUM_MODEL,
        },
        "cache": {
            "enabled": ai_cache_config.is_cache_enabled(),
            "features": sorted(ai_cache_config.get_enabled_features()),
            **ai_cache.cache_stats.snapshot(),
        },
        "per_process": True,
        **_failure_ledger.snapshot(),
    }


def _get_client():
    """Lazily create the Gemini client; returns None when no key is set."""
    global _client
    if not settings.GEMINI_API_KEY:
        return None
    if _client is None:
        from google import genai
        from google.genai import types

        # Pinned explicitly: preview models (e.g. gemini-3.1-pro-preview) are
        # only served on v1beta, and the SDK's default version differs
        # between releases (requirements.txt does not pin google-genai).
        _client = genai.Client(
            api_key=settings.GEMINI_API_KEY,
            http_options=types.HttpOptions(api_version="v1beta"),
        )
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


def _cache_skip_reason(text: str, policy: CachePolicy) -> Optional[str]:
    """Why ``text`` must NOT be stored, or None when it is safe to replay.

    Never store a degraded answer (an outage or retired model would keep
    being served after the fix), anything that is not a JSON object (every
    feature requests JSON mode; prose or a truncated body is not worth
    replaying), or an answer the caller's own parser rejects.
    """
    if is_ai_failure(text):
        return "failure"
    try:
        if not isinstance(json.loads(text), dict):
            return "invalid_json"
    except (json.JSONDecodeError, ValueError):
        return "invalid_json"
    if policy.is_usable is not None:
        try:
            if not policy.is_usable(text):
                return "unusable"
        except Exception:
            return "unusable"
    return None


async def generate_text(
    system_prompt: str,
    user_prompt: str,
    model: Optional[str] = None,
    cache: Optional[CachePolicy] = None,
) -> str:
    """
    Generate a structured (JSON-mode) text completion.

    ``model`` (Task 46): optional override of the default
    ``settings.GEMINI_MODEL`` — the prediction service passes the premium
    thinking model for PREMIUM-tier users and the default flash model for
    FREE-tier users. All other callers are unchanged (default None).

    ``cache``: optional ``CachePolicy``. When the AI response cache is
    enabled for the policy's feature, an identical earlier answer is
    returned without calling the provider, and a fresh usable answer is
    stored for next time (docs/ai-response-cache-design.md). Without a
    policy, or with the cache off, behaviour is exactly the uncached path.

    Returns the model's text, or the deterministic canned fallback when
    GEMINI_API_KEY is unset (or the API call fails — failures are logged
    and degraded rather than raised, mirroring server.ts). Canned
    fallbacks are never cached.
    """
    resolved_model = model or settings.GEMINI_MODEL
    if cache is None or not ai_cache_config.is_cache_active_for(cache.feature):
        return await _generate_text_uncached(system_prompt, user_prompt, resolved_model)

    key = ai_cache.build_key(resolved_model, system_prompt, user_prompt, cache)
    cached = await ai_cache.lookup(key)
    if cached is not None:
        ai_cache.cache_stats.record("hits")
        logger.info("ai_cache feature=%s outcome=hit", cache.feature)
        return cached
    ai_cache.cache_stats.record("misses")
    logger.info("ai_cache feature=%s outcome=miss", cache.feature)

    async def _produce() -> str:
        text = await _generate_text_uncached(system_prompt, user_prompt, resolved_model)
        reason = _cache_skip_reason(text, cache)
        if reason is not None:
            ai_cache.cache_stats.record_skip(reason)
        elif await ai_cache.store(
            key,
            policy=cache,
            model=resolved_model,
            response=text,
            ttl_seconds=ai_cache_config.get_ttl_seconds(cache.feature),
        ):
            ai_cache.cache_stats.record("stores")
        return text

    return await ai_cache.run_single_flight(key, _produce)


async def _generate_text_uncached(
    system_prompt: str, user_prompt: str, model: str
) -> str:
    client = _get_client()
    if client is None:
        _log_and_record_failure("generate_text", None, no_key=True)
        return _CANNED_TEXT

    try:
        response = await client.aio.models.generate_content(
            model=model,
            contents=user_prompt,
            config={
                "system_instruction": system_prompt,
                "response_mime_type": "application/json",
            },
        )
        _failure_ledger.record_success()
        return _extract_text(response)
    except Exception as exc:
        _log_and_record_failure("generate_text", exc)
        return _CANNED_TEXT


def _vision_cache_key(
    system_prompt: str, user_prompt: str, image_bytes: bytes, mime_type: str
) -> str:
    """Hash for a vision request: the prompts plus the image itself (a
    different photo must never be served the same reading)."""
    payload = json.dumps(
        [
            ai_cache.CACHE_SCHEMA_VERSION,
            settings.GEMINI_MODEL,
            "shared",
            system_prompt,
            user_prompt,
            mime_type,
        ],
        ensure_ascii=False,
        separators=(",", ":"),
    )
    import hashlib

    return hashlib.sha256(
        payload.encode("utf-8") + b"\x00" + image_bytes
    ).hexdigest()


async def generate_vision(
    system_prompt: str,
    user_prompt: str,
    image_bytes: bytes,
    mime_type: str,
) -> str:
    """
    Generate a vision (multimodal) completion over the given image bytes.

    Same graceful-degradation contract as generate_text. The image is
    never persisted — it lives in memory only for the duration of the call
    (and inside the cache key's hash, never stored).
    """
    # Exact-match cache for repeat uploads of the same image with the same
    # prompts (coffee reading). Only when enabled for coffee_reading.
    if ai_cache_config.is_cache_active_for("coffee_reading"):
        vkey = _vision_cache_key(system_prompt, user_prompt, image_bytes, mime_type)
        cached = await ai_cache.lookup(vkey)
        if cached is not None:
            ai_cache.cache_stats.record("hits")
            logger.info("ai_cache feature=coffee_reading outcome=hit")
            return cached
        ai_cache.cache_stats.record("misses")
        logger.info("ai_cache feature=coffee_reading outcome=miss")

        async def _produce() -> str:
            text = await _generate_vision_uncached(
                system_prompt, user_prompt, image_bytes, mime_type
            )
            reason = _cache_skip_reason(text, CachePolicy.shared("coffee_reading"))
            if reason is not None:
                ai_cache.cache_stats.record_skip(reason)
            elif await ai_cache.store(
                vkey,
                policy=CachePolicy.shared("coffee_reading"),
                model=settings.GEMINI_MODEL,
                response=text,
                ttl_seconds=ai_cache_config.get_ttl_seconds("coffee_reading"),
            ):
                ai_cache.cache_stats.record("stores")
            return text

        return await ai_cache.run_single_flight(vkey, _produce)

    return await _generate_vision_uncached(
        system_prompt, user_prompt, image_bytes, mime_type
    )


async def _generate_vision_uncached(
    system_prompt: str, user_prompt: str, image_bytes: bytes, mime_type: str
) -> str:
    client = _get_client()
    if client is None:
        _log_and_record_failure("generate_vision", None, no_key=True)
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
        _failure_ledger.record_success()
        return _extract_text(response)
    except Exception as exc:
        _log_and_record_failure("generate_vision", exc)
        return _CANNED_VISION
