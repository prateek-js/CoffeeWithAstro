"""
FastAPI route handlers for the payment gateway simulation (Task C).

Routes:
  POST /payments/initiate    — create a PENDING payment for a given
                                kind + reference_id (price is always
                                server-computed; see
                                `app.services.payment_service`) and return
                                a redirect_url the client can navigate to.
  GET  /payments/{id}/status — return the payment's current status,
                                lazily resolving it if its simulated
                                delay has elapsed.

`redirect_url` is deliberately a *relative* path (`/checkout/{id}`) so it
resolves same-origin today. When a real payment gateway is integrated,
this handler would instead return that gateway's fully-qualified external
checkout URL — the frontend needs no changes either way, since navigating
to a relative or absolute URL is identical from its perspective.
"""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import UserContext, get_current_user
from app.database import get_db
from app.schemas.payments import (
    InitiatePaymentRequest,
    InitiatePaymentResponse,
    PaymentStatusResponse,
)
from app.services import payment_service
from app.services.discount_service import InvalidDiscountCodeError, normalize_code
from app.services.payment_service import (
    PaymentOwnershipError,
    UnknownKindError,
    UnknownReferenceError,
)

router = APIRouter(tags=["payments"])


@router.post("/payments/initiate", response_model=InitiatePaymentResponse)
async def initiate_payment(
    request: InitiatePaymentRequest,
    user: UserContext = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Start a simulated checkout for `kind`/`reference_id`.

    422s for an unregistered `kind` or an invalid `reference_id` for an
    otherwise-known `kind` (e.g. an unknown credit-pack id). 403s when the
    `reference_id` names a caller-owned resource (e.g. a kundli) the payer
    does not own — the kundli-scoped kinds enforce that backend-side
    (`PaymentOwnershipError`), so this endpoint is safe to hit directly
    with any reference.
    """
    try:
        payment = await payment_service.initiate_payment(
            db,
            user_id=user.user_id,
            kind=request.kind,
            reference_id=request.reference_id,
            simulate_outcome=request.simulate_outcome,
            discount_code=request.discount_code,
        )
    except PaymentOwnershipError:
        raise HTTPException(
            status_code=403,
            detail={
                "error": "payment_ownership",
                "message": (
                    f"reference_id {request.reference_id!r} for kind "
                    f"{request.kind!r} does not belong to the requesting user"
                ),
            },
        )
    except UnknownKindError:
        raise HTTPException(
            status_code=422,
            detail={
                "error": "unknown_kind",
                "message": f"Unknown payment kind: {request.kind!r}.",
            },
        )
    except UnknownReferenceError:
        raise HTTPException(
            status_code=422,
            detail={
                "error": "unknown_reference",
                "message": (
                    f"Unknown reference_id {request.reference_id!r} for "
                    f"kind {request.kind!r}."
                ),
            },
        )
    except InvalidDiscountCodeError as exc:
        raise HTTPException(
            status_code=422,
            detail={
                "error": "invalid_discount_code",
                "reason": exc.reason,
                "message": f"Discount code {exc.code!r} is not valid: {exc.reason}.",
            },
        )

    return InitiatePaymentResponse(
        payment_id=payment.id,
        status=payment.status,
        kind=payment.kind,
        reference_id=payment.reference_id,
        amount_in_rupees=payment.amount_in_rupees,
        redirect_url=f"/checkout/{payment.id}",
        discount_code=normalize_code(request.discount_code)
        if request.discount_code
        else None,
    )


@router.get("/payments/{payment_id}/status", response_model=PaymentStatusResponse)
async def get_payment_status(
    payment_id: str,
    user: UserContext = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Return `payment_id`'s current status, resolving it first if its
    simulated delay has elapsed.

    404s for a missing payment OR one owned by a different user — the
    same response either way, so polling can't be used to probe for the
    existence of another user's payment ids.
    """
    payment = await payment_service.get_payment_for_user(db, payment_id, user.user_id)
    if payment is None:
        raise HTTPException(status_code=404, detail={"error": "payment_not_found"})

    return PaymentStatusResponse(
        payment_id=payment.id,
        status=payment.status,
        kind=payment.kind,
        reference_id=payment.reference_id,
        amount_in_rupees=payment.amount_in_rupees,
    )
