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

A user with no Subscription row yet is treated as FREE tier with zero
usage — the row is auto-created by Auth.js signIn (Task 20); this helper
only reads/updates it.

Transactionality: state changes are applied and committed inside this
helper (one commit per consumed call). A caller whose AI call fails
afterwards does not get the deduction rolled back — the charge stands
(the question was served); the helper is invoked at most once per
request, so there is no double-charge on retry within the same request.
"""
from __future__ import annotations

from dataclasses import dataclass

from fastapi import HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.services.subscription_service import get_subscription

FREE_QUESTIONS_LIMIT = 10


class QuotaExhaustedError(Exception):
    """Raised internally when both free questions and tokens are exhausted."""

    def __init__(self) -> None:
        super().__init__("quota_exhausted")


@dataclass
class QuotaResult:
    """Remaining balance snapshot after a successful quota consumption."""

    free_questions_remaining: int
    token_balance: int


async def check_and_consume_quota(user_id: str, db: AsyncSession) -> QuotaResult:
    """
    Consume one AI question for `user_id`, enforcing the 10-free-then-tokens
    economy. Raises HTTPException(402, {"error": "quota_exhausted"}) when
    both the free allowance and token balance are exhausted.
    """
    subscription = await get_subscription(db, user_id)

    # No row yet (fresh signup racing this request): FREE tier, zero usage —
    # the free allowance simply hasn't been consumed.
    if subscription is None:
        return QuotaResult(free_questions_remaining=FREE_QUESTIONS_LIMIT, token_balance=0)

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

    await db.commit()
    raise HTTPException(status_code=402, detail={"error": "quota_exhausted"})
