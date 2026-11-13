"""
AI response cache configuration (docs/ai-response-cache-design.md).

Same discipline as app/ai_quota_config.py: every value is env-overridable
and read at call time (not import time), and a bad override falls back to
the safe built-in default instead of raising.

  AI_CACHE_ENABLED              master switch; OFF unless truthy
                                ("1", "true", "yes", "on").
  AI_CACHE_FEATURES             comma-separated features allowed to use the
                                cache. Default: the deterministic report
                                features only. Chat and dream are opt-in:
                                set e.g. "yearly_report,jaimini_reading,
                                prediction,chat".
  AI_CACHE_TTL_<FEATURE>_SECONDS  per-feature lifetime of a stored answer;
                                0 disables the cache for that feature.
"""
from __future__ import annotations

import os
from typing import FrozenSet

from app.ai_quota_config import (
    FEATURE_CHAT,
    FEATURE_COFFEE_READING,
    FEATURE_DREAM,
    FEATURE_JAIMINI_READING,
    FEATURE_PREDICTION,
    FEATURE_YEARLY_REPORT,
)

_TRUTHY = frozenset({"1", "true", "yes", "on"})

# Features that may use the cache unless AI_CACHE_FEATURES overrides it.
_DEFAULT_FEATURES: FrozenSet[str] = frozenset(
    {
        FEATURE_YEARLY_REPORT,
        FEATURE_JAIMINI_READING,
        FEATURE_PREDICTION,
        FEATURE_CHAT,
        FEATURE_DREAM,
        FEATURE_COFFEE_READING,
    }
)

_HOUR = 3600
_DAY = 24 * _HOUR

# Default answer lifetime per feature (seconds). Unknown features get 24 h.
_DEFAULT_TTL_SECONDS = {
    FEATURE_YEARLY_REPORT: 30 * _DAY,
    FEATURE_JAIMINI_READING: 30 * _DAY,
    FEATURE_PREDICTION: _DAY,
    FEATURE_DREAM: _DAY,
    FEATURE_CHAT: 6 * _HOUR,
    FEATURE_COFFEE_READING: _DAY,
}
_FALLBACK_TTL_SECONDS = _DAY


def is_cache_enabled() -> bool:
    """Master switch (default OFF)."""
    return os.environ.get("AI_CACHE_ENABLED", "").strip().lower() in _TRUTHY


def get_enabled_features() -> FrozenSet[str]:
    raw = os.environ.get("AI_CACHE_FEATURES")
    if raw is None:
        return _DEFAULT_FEATURES
    return frozenset(part.strip() for part in raw.split(",") if part.strip())


def get_ttl_seconds(feature: str) -> int:
    """Lifetime of a stored answer for `feature`; <= 0 means "do not cache"."""
    default = _DEFAULT_TTL_SECONDS.get(feature, _FALLBACK_TTL_SECONDS)
    raw = os.environ.get(f"AI_CACHE_TTL_{feature.upper()}_SECONDS")
    if raw is None:
        return default
    try:
        return int(raw)
    except ValueError:
        return default


def is_cache_active_for(feature: str) -> bool:
    """True when the master switch is on, the feature is allowed, and its
    TTL is positive."""
    return (
        is_cache_enabled()
        and feature in get_enabled_features()
        and get_ttl_seconds(feature) > 0
    )
