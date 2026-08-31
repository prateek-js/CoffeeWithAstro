"""
AI quota enforcement (Task 30) — implements requirements #36–41's token
economy, shared by Barista Chat (Task 31), the Prediction Engine narrative
(Task 33), and the Coffee Cup Reader (Task 34).

Rules:
  - The first 10 AI questions per user are free (tracked via
    `Subscription.freeQuestionsUsed`).
  - After that, each call deducts 1 from `Subscription.tokenBalance`.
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
afterwards does not get the deduction rolled back — the charge stands
(the question was served). Callers must invoke this helper at most once
per request; no-retry/double-charge discipline is the caller's
obligation, not something this module enforces.
"""
from __future__ import annotations

from dataclasses import dataclass

from fastapi import HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.services.subscription_service import get_subscription

FREE_QUESTIONS_LIMIT = 10

_QUOTA_EXHAUSTED_DETAIL = {"error": "quota_exhausted"}


@dataclass
class QuotaResult:
    """Remaining balance snapshot after a successful quota consumption."""

    free_questions_remaining: int
    token_balance: int


async def check_and_consume_quota(user_id: str, db: AsyncSession) -> QuotaResult:
    """
    Consume one AI question for `user_id`, enforcing the 10-free-then-tokens
    economy. Raises HTTPException(402, {"error": "quota_exhausted"}) when
    both the free allowance and token balance are exhausted — including
    when the user has no Subscription row at all (fail closed; see module
    docstring).
    """
    subscription = await get_subscription(db, user_id, for_update=True)

    # Fail closed: signIn (Task 20) should have created the row; a missing
    # row must not yield a repeatable, untracked full free allowance.
    if subscription is None:
        raise HTTPException(status_code=402, detail=_QUOTA_EXHAUSTED_DETAIL)

    if subscription.free_questions_used < FREE_QUESTIONS_LIMIT:
        subscription.free_questions_used += 1
        await db.commit()
        return QuotaResult(
            free_questions_remaining=FREE_QUESTIONS_LIMIT - subscription.free_questions_used,
            token_balance=subscription.token_balance,
        )

    if subscription.token_balance > 0:
        subscription.token_balance -= 1
        await db.commit()
        return QuotaResult(
            free_questions_remaining=0,
            token_balance=subscription.token_balance,
        )

    raise HTTPException(status_code=402, detail=_QUOTA_EXHAUSTED_DETAIL)
