"""
Simulated-purchase gate configuration (TASK-036).

Single source of truth for the `SIMULATED_PURCHASES_ENABLED` env flag
that gates the two SIMULATED instant-buy endpoints:

  - POST /subscription/purchase-pack (Task 42's mobile instant credit-pack
    buy)
  - POST /subscription/purchase-plan (TASK-029's mobile instant plan buy)

Both grant real tier/credits without any payment provider being
contacted — the review finding (2026-09-27, Track 2) was that they are
live and reachable: any authenticated user can grant themselves PREMIUM
for free. The web app buys through the real checkout flow
(`POST /payments/initiate` + `/checkout/{id}` polling), which this flag
does not touch.

Placement note: a helper module here (rather than a field on the
pydantic `app.config.Settings`) mirrors `app/payment_config.py` and
`app/ai_quota_config.py` — the flag is read at call time (not import),
so tests and deployments can flip it dynamically, and a missing/blank
value fails closed to disabled.
"""
from __future__ import annotations

import os

# Truthy spellings accepted for SIMULATED_PURCHASES_ENABLED. Anything else
# (including the variable being unset/blank) means OFF — the same
# fail-closed posture as payment_config's numeric fallbacks.
_TRUTHY = {"1", "true", "yes", "on"}


def simulated_purchases_enabled() -> bool:
    """
    Whether the SIMULATED instant-buy endpoints may grant tier/credits.

    Default OFF: /subscription/purchase-pack and /subscription/purchase-plan
    return 403 simulated_purchases_disabled unless
    SIMULATED_PURCHASES_ENABLED is explicitly set to a truthy value
    (1/true/yes/on, case-insensitive). Read dynamically so changing the
    env takes effect without a code edit; the checkout flow
    (/payments/initiate) is unaffected and remains the legitimate path.
    """
    raw = os.environ.get("SIMULATED_PURCHASES_ENABLED")
    if raw is None:
        return False
    return raw.strip().lower() in _TRUTHY
