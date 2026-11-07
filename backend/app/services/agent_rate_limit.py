"""
Per-grant rate limiter for the /agent/v1 API (TASK-053, Phase 3).

A fixed-window counter in process memory: (grant_id, window-start-minute)
-> request count, swept lazily so old windows do not accumulate.

NOTE (v1): this limiter is IN-MEMORY, PER-INSTANCE — acceptable for v1 per
the task decision. With N behind one load balancer the effective limit is
N x AGENT_RATE_LIMIT_PER_MINUTE and a restart clears all counters. Moving
it to Redis (or a shared store) is the eventual fix; the check function
interface below is the only thing that would need to change.
"""
from __future__ import annotations

import threading
import time
from dataclasses import dataclass

from app.ai_quota_config import get_agent_rate_limit_per_minute

_LOCK = threading.Lock()

# (grant_id, window_start_epoch_minute) -> count. Bounded by the sweeper.
_buckets: dict[tuple[str, int], int] = {}

# Sweep buckets older than this many seconds off the dict. Generous: the
# working set is (active grants x 2) entries at most.
_WINDOW_SECONDS = 60
_SWEEP_AFTER_SECONDS = 180


@dataclass
class RateLimitState:
    """Result of one rate-limit check."""

    allowed: bool
    limit: int
    remaining: int
    retry_after_seconds: int


def check_rate_limit(grant_id: str, *, now: float | None = None) -> RateLimitState:
    """
    Count one request for `grant_id` against the current 60s window and
    say whether it is allowed. The limit is re-read from config on every
    call (env-overridable without restarts, matching ai_quota_config's
    discipline).

    If a test or caller needs a deterministic window, pass `now` (Unix
    seconds).
    """
    moment = time.time() if now is None else now
    window_start = int(moment // _WINDOW_SECONDS) * _WINDOW_SECONDS
    limit = get_agent_rate_limit_per_minute()

    with _LOCK:
        # Lazy sweep: drop windows that ended more than _SWEEP_AFTER_SECONDS
        # ago. Runs inside the lock so concurrent updates stay consistent;
        # the dict is tiny (bounded by active grants), so the sweep is cheap.
        stale_before = window_start - (_SWEEP_AFTER_SECONDS // _WINDOW_SECONDS)
        for key in [k for k in _buckets if k[1] <= stale_before]:
            del _buckets[key]

        key = (grant_id, window_start)
        count = _buckets.get(key, 0)
        if count >= limit:
            retry_after = window_start + _WINDOW_SECONDS - int(moment)
            return RateLimitState(
                allowed=False,
                limit=limit,
                remaining=0,
                retry_after_seconds=max(1, retry_after),
            )
        _buckets[key] = count + 1
        return RateLimitState(
            allowed=True,
            limit=limit,
            remaining=limit - (count + 1),
            retry_after_seconds=0,
        )


def reset_rate_limiter() -> None:
    """Clear all counters (tests use this to isolate rate-limit state)."""
    with _LOCK:
        _buckets.clear()
