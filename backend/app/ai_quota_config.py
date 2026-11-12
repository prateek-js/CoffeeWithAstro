"""
AI quota configuration (Task 42).

Single source of truth for the token economy's tunables. Every value is
env-overridable so ops can change free allowances or per-feature
consumption rates WITHOUT code edits at call sites — the acceptance
criterion "changing config changes actual consumption without code
edits" is satisfied by reading these values at consumption time (the
helpers re-read `os.environ` on each access so tests and deployments can
override dynamically, not just at import time).

Values:
  - FREE_QUESTIONS_LIMIT      default 10 (env: AI_FREE_QUESTIONS_LIMIT)
  - FEATURE_CREDIT_RATES      per-feature credits-per-use for "chat",
                              "prediction", "coffee_reading", "dream",
                              "jaimini_reading", "yearly_report"
                              (env: AI_CREDIT_RATE_CHAT etc., default 1 each)

The credit-pack catalog used to live here as a hardcoded list; since
Task G it is a DB-backed, admin-configurable table — see
`app/services/credit_pack_service.py` and the `credit_packs` Prisma model.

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
FEATURE_JAIMINI_READING = "jaimini_reading"
FEATURE_YEARLY_REPORT = "yearly_report"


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


# ---------------------------------------------------------------------------
# TASK-053 Phase 3 — per-grant tunables for the /agent/v1 API.
# Same discipline as above: env-overridable, read at consumption time (not
# import time), bad values fall back to the built-in default.
# ---------------------------------------------------------------------------

def get_agent_default_daily_credit_cap() -> int:
    """
    The per-grant DAILY credit cap applied when an agent_grants row has no
    cap of its own (dailyCreditCap IS NULL). Default 5 credits/day, env-
    overridable via AGENT_DEFAULT_DAILY_CREDIT_CAP. Read dynamically so a
    deployment can change it without code edits. An explicit 0 is honored
    (all billed agent usage blocked for cap-less grants); a bad/missing
    value falls back to 5 (fail-closed to a low default, never unlimited).
    """
    return _env_int("AGENT_DEFAULT_DAILY_CREDIT_CAP", 5)


def get_agent_rate_limit_per_minute() -> int:
    """
    Per-grant request limit on /agent/v1/* (any scope), per rolling minute.
    Default 30, env-overridable via AGENT_RATE_LIMIT_PER_MINUTE. Floored at
    1 so a bad override can never fully wedge the endpoint (a 0-limit would
    reject every request forever), and a bad value falls back to 30.
    """
    return max(_env_int("AGENT_RATE_LIMIT_PER_MINUTE", 30), 1)
