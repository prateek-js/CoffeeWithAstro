"""
Pydantic request/response models for the payment gateway simulation API
(Task C).

Field names are plain snake_case with no aliasing — following the service's
default convention (see `app.schemas.subscription`'s docstring for the one
deliberate exception).
"""
from __future__ import annotations

from typing import Literal, Optional

from pydantic import BaseModel, Field

PaymentStatus = Literal["PENDING", "SUCCEEDED", "FAILED"]


class InitiatePaymentRequest(BaseModel):
    """
    Request body for POST /payments/initiate.

    Deliberately has no `amount_in_rupees` field — the price is always
    computed server-side from `kind` + `reference_id` (see
    `app.services.payment_service.KIND_HANDLERS`) so a client can never
    tamper with what it's charged.

    `simulate_outcome` only has an effect while the active provider is
    "simulated" (see `app.payment_config`); a real gateway integration
    would ignore or reject this field, since the gateway alone decides the
    outcome. It exists purely so tests/QA can exercise the failure path.
    """

    kind: str = Field(..., min_length=1)
    reference_id: str = Field(..., min_length=1)
    simulate_outcome: Literal["succeed", "fail"] = "succeed"
    discount_code: Optional[str] = Field(default=None, min_length=1)


class InitiatePaymentResponse(BaseModel):
    """Response body for POST /payments/initiate."""

    payment_id: str
    status: PaymentStatus
    kind: str
    reference_id: str
    amount_in_rupees: int
    redirect_url: str
    discount_code: Optional[str] = None


class PaymentStatusResponse(BaseModel):
    """Response body for GET /payments/{id}/status."""

    payment_id: str
    status: PaymentStatus
    kind: str
    reference_id: str
    amount_in_rupees: int
