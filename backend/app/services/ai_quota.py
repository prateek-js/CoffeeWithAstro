"""
AI quota enforcement (Tasks 30 + 42) — implements requirements #36–41's
token economy, shared by Barista Astro AI chat (Task 31/42), the Prediction
Engine narrative (Task 33), and the Coffee Cup Reader (Task 34).

Rules:
  - The first Y AI questions per user are free (tracked via
    `Subscription.freeQuestionsUsed`), where Y is config-driven
    (`app.config.ai_quota_config.get_free_questions_limit`, default 10).
  - After that, each call deducts the feature's credits-per-use rate from
    `Subscription.tokenBalance` — per-feature config
    (`get_credit_rate`, default 1 = the historical flat 1:1).
  - When both are exhausted, raises HTTPException 402 with
    {"error": "quota_exhausted"}.

A user with no Subscription row yet is a fail-closed case: the row is
normally auto-created by Auth.js signIn (Task 20), so a missing row here
means that hook failed (or the row was deleted). We raise 402 rather than
granting a fresh untracked allowance — a row-less user must never get an
unbounded, unrecorded free supply (fix iteration 1, Finding 1). This
helper only reads/updates the row; it never creates it.

Concurrency: the row is read with SELECT ... FOR UPDATE so concurrent
requests for the same user serialize on the row lock and cannot double-
spend the free counter or token balance (fix iteration 1, Finding 2).

Transactionality: state changes are applied and committed inside this
helper (one commit per consumed call). A caller whose AI call fails
afterwards must call refund_quota (same user/feature) so the charge does
not stand — a degraded canned fallback or empty provider response is not
a served question. Callers must invoke each helper at most once per
request; no-retry/double-charge discipline is the caller's obligation,
not something this module enforces.
"""
from __future__ import annotations

from dataclasses import dataclass

import logging

from fastapi import HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai_quota_config import (
    FEATURE_CHAT,
    get_credit_rate,
    get_free_questions_limit,
)
from app.services.subscription_service import get_subscription, get_user_role

logger = logging.getLogger(__name__)

# Kept as a module-level alias for backwards compatibility with existing
# imports/tests; the live value is read dynamically per call via
# get_free_questions_limit() — this constant is NOT the enforcement source.
FREE_QUESTIONS_LIMIT = 10

_QUOTA_EXHAUSTED_DETAIL = {"error": "quota_exhausted"}


@dataclass
class QuotaResult:
    """Remaining balance snapshot after a successful quota consumption."""

    free_questions_remaining: int
    token_balance: int


async def check_and_consume_quota(
    user_id: str,
    db: AsyncSession,
    *,
    feature: str = FEATURE_CHAT,
    is_admin: bool = False,
) -> QuotaResult:
    """
    Consume one AI use for `user_id` for the named `feature`, enforcing the
    Y-free-then-tokens economy (Y and the feature's credits-per-use come
    from app.config.ai_quota_config — config-driven, not code constants).
    Raises HTTPException(402, {"error": "quota_exhausted"}) when both the
    free allowance and token balance are exhausted — including when the
    user has no Subscription row at all (fail closed; see module
    docstring).

    Admin users have default unlimited quota and do not consume tokens.
    """
    if is_admin or (await get_user_role(db, user_id)) == "ADMIN":
        return QuotaResult(
            free_questions_remaining=999999,
            token_balance=999999,
        )

    subscription = await get_subscription(db, user_id, for_update=True)

    # Fail closed: signIn (Task 20) should have created the row; a missing
    # row must not yield a repeatable, untracked full free allowance.
    if subscription is None:
        raise HTTPException(status_code=402, detail=_QUOTA_EXHAUSTED_DETAIL)

    free_limit = get_free_questions_limit()
    rate = get_credit_rate(feature)

    if subscription.free_questions_used < free_limit:
        subscription.free_questions_used += 1
        await db.commit()
        return QuotaResult(
            free_questions_remaining=free_limit - subscription.free_questions_used,
            token_balance=subscription.token_balance,
        )

    if subscription.token_balance >= rate:
        subscription.token_balance -= rate
        await db.commit()
        return QuotaResult(
            free_questions_remaining=0,
            token_balance=subscription.token_balance,
        )

    raise HTTPException(status_code=402, detail=_QUOTA_EXHAUSTED_DETAIL)


async def refund_quota(
    user_id: str,
    db: AsyncSession,
    *,
    feature: str = FEATURE_CHAT,
    is_admin: bool = False,
) -> None:
    """
    Reverse one consumption made by check_and_consume_quota for `user_id`
    and `feature` — used when the AI provider fails AFTER the deduction
    (degraded canned fallback or empty output, detected via
    ai_provider.is_ai_failure). A failed call is not a served question, so
    the charge must not stand.

    Mirror of the consumption path: if the consumption hit the free
    counter, decrement it (bounded at 0 so a concurrent boundary case can
    never drive it negative); if it deducted tokens, credit the feature's
    rate back. Row is re-read FOR UPDATE so the reversal serializes
    against concurrent requests exactly like consumption does. A missing
    row or a raise inside the refund is logged and swallowed — the refund
    must never mask the response the caller is already serving.
    """
    if is_admin or (await get_user_role(db, user_id)) == "ADMIN":
        return

    try:
        subscription = await get_subscription(db, user_id, for_update=True)
        if subscription is None:
            logger.warning(
                "refund_quota: no Subscription row for %s — nothing to refund",
                user_id,
            )
            return

        rate = get_credit_rate(feature)
        if subscription.free_questions_used < get_free_questions_limit():
            # The consumption incremented the free counter; reverse it.
            subscription.free_questions_used = max(
                0, subscription.free_questions_used - 1
            )
        elif rate > 0:
            # The consumption deducted tokens; credit them back.
            subscription.token_balance += rate
        await db.commit()
    except Exception:
        logger.exception(
            "refund_quota: failed to refund %s for feature %r — charge stands",
            user_id,
            feature,
        )
