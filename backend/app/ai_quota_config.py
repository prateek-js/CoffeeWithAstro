"""
AI quota + credit-pack configuration (Task 42).

Single source of truth for the token economy's tunables. Every value is
env-overridable so ops can change free allowances, per-feature consumption
rates, or the pack catalog WITHOUT code edits at call sites — the
acceptance criterion "changing config changes actual consumption without
code edits" is satisfied by reading these values at consumption time (the
helpers re-read `os.environ` on each access so tests and deployments can
override dynamically, not just at import time).

Values:
  - FREE_QUESTIONS_LIMIT      default 10 (env: AI_FREE_QUESTIONS_LIMIT)
  - FEATURE_CREDIT_RATES      per-feature credits-per-use for "chat",
                              "prediction", "coffee_reading"
                              (env: AI_CREDIT_RATE_CHAT etc., default 1 each)
  - CREDIT_PACKS              3 simulated packs — 500; 1000 (+10% → 1100);
                              5000 (+20% → 6000) — with fixed placeholder
                              prices. Simulated checkout only; real payment
                              integration is Task 43.

Placement note: the plan named `backend/app/config/ai_quota_config.py`, but
an `app/config` package would shadow the existing `app/config.py` module
(pydantic Settings) and break every existing import — the task's "or
equivalent module" allowance is exercised, placing it at
`backend/app/ai_quota_config.py`.

Fail-closed posture: an invalid/missing env override falls back to the
built-in default rather than raising, so a typo can never crash quota
enforcement mid-request. `get_credit_rate` treats a missing/unknown
feature as rate 1 (the historical flat behavior), never 0.
"""
from __future__ import annotations

import os
from dataclasses import dataclass
from typing import Dict, List, Optional


def _env_int(name: str, default: int) -> int:
    """Read an int env var; fall back to `default` on absence or bad value."""
    raw = os.environ.get(name)
    if raw is None or raw.strip() == "":
        return default
    try:
        return int(raw)
    except (TypeError, ValueError):
        return default


def get_free_questions_limit() -> int:
    """
    The configurable free-tier chat allowance (Amendment 6 decision 2 /
    Amendment 7 requirement 2). Default Y = 10, env-overridable via
    AI_FREE_QUESTIONS_LIMIT. Read dynamically (not at import) so changing
    the env changes consumption without code edits.
    """
    return _env_int("AI_FREE_QUESTIONS_LIMIT", 10)


# Feature keys every quota consumer must use when consuming credits.
FEATURE_CHAT = "chat"
FEATURE_PREDICTION = "prediction"
FEATURE_COFFEE_READING = "coffee_reading"
FEATURE_DREAM = "dream"


def get_credit_rate(feature: str) -> int:
    """
    Credits-per-use for `feature` ("chat", "prediction", "coffee_reading").

    Defaults to 1 (preserving the pre-Task-42 flat 1:1 behavior); env-
    overridable per feature via AI_CREDIT_RATE_<FEATURE-UPPER-SNAKE>, e.g.
    AI_CREDIT_RATE_CHAT=2 makes each chat turn debit 2 tokens. A bad
    override falls back to 1 (fail-closed to the historical behavior,
    never to free use).
    """
    default = _env_int(f"AI_CREDIT_RATE_{feature.upper()}", 1)
    return max(default, 1)


@dataclass(frozen=True)
class CreditPack:
    """One simulated credit pack (Amendment 6 decision 5)."""

    id: str
    credits: int  # base pack amount
    bonus: int  # bonus credits granted on top of `credits`
    price_in_rupees: int  # fixed placeholder price — simulated checkout
    label: str


# The 3-pack catalog, backend-validated: every purchase request is checked
# against exactly these ids; unknown packs are rejected with 422.
CREDIT_PACKS: List[CreditPack] = [
    CreditPack(id="pack-500", credits=500, bonus=0, price_in_rupees=1000, label="500 credits"),
    CreditPack(
        id="pack-1000",
        credits=1000,
        bonus=100,  # +10% → 1100 total
        price_in_rupees=2000,
        label="1000 credits + 10% bonus",
    ),
    CreditPack(
        id="pack-5000",
        credits=5000,
        bonus=1000,  # +20% → 6000 total
        price_in_rupees=7000,
        label="5000 credits + 20% bonus",
    ),
]

_PACKS_BY_ID: Dict[str, CreditPack] = {p.id: p for p in CREDIT_PACKS}


def get_credit_pack(pack_id: str) -> Optional[CreditPack]:
    """Return the pack with `pack_id`, or None for an unknown id."""
    return _PACKS_BY_ID.get(pack_id)


def pack_total_credits(pack: CreditPack) -> int:
    """Total credits a pack purchase adds to tokenBalance (base + bonus)."""
    return pack.credits + pack.bonus
