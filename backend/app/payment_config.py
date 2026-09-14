"""
Payment gateway simulation configuration (Task C).

Single source of truth for the simulated checkout's tunables — the
resolution delay and the provider label — so both are env-overridable
without code edits at call sites, following the same fail-closed,
read-at-call-time pattern as `app.ai_quota_config`.

When a real payment gateway is integrated, `get_provider()` and the delay
below are the only pieces of this module that stop applying — the
`Payment` model, the `KIND_HANDLERS` registry, and the router contract
(`POST /payments/initiate`, `GET /payments/{id}/status`) are designed to
stay unchanged (see `app.services.payment_service` module docstring).
"""
from __future__ import annotations

import os

SIMULATED_PROVIDER = "simulated"


def get_simulation_delay_seconds() -> int:
    """
    Seconds a simulated payment stays PENDING before it becomes eligible
    for resolution. Default 5s (fast enough for interactive/test polling,
    slow enough to observably exercise the "pending" state).
    Env-overridable via PAYMENT_SIMULATION_DELAY_SECONDS.
    """
    raw = os.environ.get("PAYMENT_SIMULATION_DELAY_SECONDS")
    if raw is None or raw.strip() == "":
        return 5
    try:
        return max(int(raw), 0)
    except (TypeError, ValueError):
        return 5


def get_provider() -> str:
    """
    The active payment provider label, stamped onto every new Payment row.
    Always "simulated" until a real gateway is integrated (Task 43-style
    follow-up) — env-overridable only so tests/staging can label
    differently without code edits.
    """
    return os.environ.get("PAYMENT_PROVIDER", SIMULATED_PROVIDER)
