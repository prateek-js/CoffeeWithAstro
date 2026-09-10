"""
Pydantic response model for the subscription API (Task 20).

Every other response schema in this service (RuleResponse, ChartResponse,
...) uses plain snake_case field names with no aliasing. This one is a
deliberate, scoped exception: plan.md's acceptance criterion pins the exact
JSON shape as `{tier, tokenBalance, freeQuestionsUsed}` (camelCase),
mirroring the Prisma `Subscription` model's own field names
(`tokenBalance`, `freeQuestionsUsed` in schema.prisma) rather than this
service's usual convention — the plan is precise about response casing
elsewhere too (e.g. `POST /geocode` returning `{ lat, lng, display_name }`
matches `GeocodeResponse.display_name` exactly), so this is read as an
intentional, literal contract rather than a paraphrase. Camelcasing is
achieved via `Field(alias=...)` + `populate_by_name=True` so the Python
side can stay snake_case while the wire format matches the plan.

`freeQuestionsLimit` (added post-plan) exposes the backend's
env-overridable free-question allowance (`AI_FREE_QUESTIONS_LIMIT`) so
clients — the Expo app's quota counter in particular — can render the
remaining-questions display from the authoritative limit instead of a
hardcoded local constant.
"""
from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class SubscriptionResponse(BaseModel):
    """Response body for GET /subscription/me."""

    model_config = ConfigDict(populate_by_name=True)

    tier: Literal["FREE", "PREMIUM"]
    token_balance: int = Field(alias="tokenBalance")
    free_questions_used: int = Field(alias="freeQuestionsUsed")
    free_questions_limit: int = Field(alias="freeQuestionsLimit")
