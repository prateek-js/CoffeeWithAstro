"""
Tests for the payment gateway simulation (Task C):
app.services.payment_service and the /payments/* router endpoints.

Since Task G the credit_pack kind prices/credits against the DB-backed
`credit_packs` catalog, so the pack row is scripted into each FakeDB
sequence at the position the service executes its lookup.

Follows conftest.py's shared fixture conventions (FakeDB,
override_app_with_db, make_test_client, make_authenticated_user).
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from unittest.mock import MagicMock

import pytest

from app.models.credit_pack import CreditPack
from app.models.payment import Payment
from app.models.subscription import Subscription
from app.services import credit_pack_service, payment_service
from tests.conftest import (
    CapturingFakeDB,
    FakeDB,
    clear_app_overrides,
    make_authenticated_user,
    make_test_client,
    override_app_with_db,
)


def _make_pack(
    *,
    pack_id: str = "pack-500",
    label: str = "500 credits",
    credits: int = 500,
    bonus: int = 0,
    price_in_rupees: int = 1000,
    active: bool = True,
) -> CreditPack:
    return CreditPack(
        id=pack_id,
        label=label,
        credits=credits,
        bonus=bonus,
        price_in_rupees=price_in_rupees,
        active=active,
        created_at=datetime.now(timezone.utc),
        updated_at=datetime.now(timezone.utc),
    )


def _make_payment(
    *,
    payment_id: str = "pay-1",
    user_id: str = "test-user-id",
    kind: str = "credit_pack",
    reference_id: str = "pack-500",
    amount_in_rupees: int = 1000,
    status: str = "PENDING",
    simulated_outcome: str = "succeed",
    resolves_at: datetime | None = None,
) -> Payment:
    return Payment(
        id=payment_id,
        user_id=user_id,
        kind=kind,
        reference_id=reference_id,
        amount_in_rupees=amount_in_rupees,
        status=status,
        provider="simulated",
        simulated_outcome=simulated_outcome,
        resolves_at=resolves_at or (datetime.now(timezone.utc) + timedelta(minutes=5)),
        created_at=datetime.now(timezone.utc),
        completed_at=None,
    )


def _make_subscription(*, user_id: str = "test-user-id", token_balance: int = 0) -> Subscription:
    return Subscription(
        id=f"sub-{user_id}",
        user_id=user_id,
        tier="FREE",
        token_balance=token_balance,
        free_questions_used=0,
        started_at=datetime.now(timezone.utc),
        expires_at=None,
    )


# ---------------------------------------------------------------------------
# payment_service.initiate_payment
# ---------------------------------------------------------------------------

class TestInitiatePayment:
    @pytest.mark.asyncio
    async def test_unknown_kind_raises(self):
        db = FakeDB([None])
        with pytest.raises(payment_service.UnknownKindError):
            await payment_service.initiate_payment(
                db,
                user_id="user-1",
                kind="not-a-kind",
                reference_id="whatever",
                simulate_outcome="succeed",
            )

    @pytest.mark.asyncio
    async def test_unknown_reference_raises(self):
        db = FakeDB([None])  # pack lookup misses
        with pytest.raises(payment_service.UnknownReferenceError):
            await payment_service.initiate_payment(
                db,
                user_id="user-1",
                kind="credit_pack",
                reference_id="not-a-pack",
                simulate_outcome="succeed",
            )

    @pytest.mark.asyncio
    async def test_computes_price_from_pack_catalog_and_stays_pending(self):
        pack = _make_pack(pack_id="pack-1000", credits=1000, bonus=100, price_in_rupees=2000)
        # Sequence: pack lookup, in-flight-PENDING lookup (dedup), then the
        # repeated-None any further executes (payment insert has no reads).
        db = FakeDB([pack, None])

        payment = await payment_service.initiate_payment(
            db,
            user_id="user-1",
            kind="credit_pack",
            reference_id="pack-1000",
            simulate_outcome="succeed",
        )

        assert payment.amount_in_rupees == 2000
        assert payment.status == payment_service.STATUS_PENDING
        assert payment.resolves_at > datetime.now(timezone.utc)

    @pytest.mark.asyncio
    async def test_in_flight_pending_payment_is_returned_not_duplicated(self):
        """2026-10 review fix (Critical #2): while an earlier PENDING
        payment for the same user/kind/reference is in flight, a
        re-initiate (double-tapped Unlock) returns that row instead of
        writing a second one whose resolution would stack the effect."""
        in_flight = _make_payment(
            payment_id="pay-in-flight", reference_id="pack-1000", status="PENDING"
        )
        # Sequence: pack lookup, in-flight-PENDING lookup (hits).
        db = FakeDB([_make_pack(pack_id="pack-1000"), in_flight])

        payment = await payment_service.initiate_payment(
            db,
            user_id="test-user-id",
            kind="credit_pack",
            reference_id="pack-1000",
            simulate_outcome="succeed",
        )

        assert payment is in_flight
        assert payment.status == payment_service.STATUS_PENDING
        # The dedup lookup filtered on the caller's user/kind/reference +
        # PENDING status (FakeDB can't evaluate WHERE clauses — assert the
        # filter columns are present in the SQL, per the test_initiate_plan_
        # lookup_filters_on_active convention; Payment's columns are
        # camelCase-quoted, hence "userId"/"referenceId").
        assert all(
            col in str(db.statements[1])
            for col in ("userId", "kind", "referenceId", "status")
        )

    @pytest.mark.asyncio
    async def test_resolved_payment_allows_fresh_initiate(self):
        """Only PENDING is deduped — a resolved payment (SUCCEEDED grants
        are consumed, FAILED means "try again") must not block a new one."""
        from app.models.payment import Payment as PaymentModel

        resolved = _make_payment(
            payment_id="pay-old", reference_id="pack-1000", status="SUCCEEDED"
        )
        # Sequence: pack lookup, in-flight-PENDING lookup (misses — the
        # scripted row is SUCCEEDED but the WHERE clause filters it in
        # real SQL; here the script simply returns the next value).
        db = FakeDB([_make_pack(pack_id="pack-1000"), None])

        payment = await payment_service.initiate_payment(
            db,
            user_id="test-user-id",
            kind="credit_pack",
            reference_id="pack-1000",
            simulate_outcome="succeed",
        )

        assert payment is not resolved
        assert isinstance(payment, PaymentModel)
        assert payment.status == payment_service.STATUS_PENDING


# ---------------------------------------------------------------------------
# payment_service.resolve_if_due
# ---------------------------------------------------------------------------

class TestResolveIfDue:
    @pytest.mark.asyncio
    async def test_not_yet_due_stays_pending(self):
        payment = _make_payment(resolves_at=datetime.now(timezone.utc) + timedelta(minutes=5))
        db = FakeDB([None])

        resolved = await payment_service.resolve_if_due(db, payment)

        assert resolved.status == payment_service.STATUS_PENDING
        assert resolved.completed_at is None

    @pytest.mark.asyncio
    async def test_due_succeeds_and_credits_pack_exactly_once(self):
        subscription = _make_subscription(token_balance=50)
        pack = _make_pack(pack_id="pack-500", credits=500, bonus=0)
        payment = _make_payment(
            resolves_at=datetime.now(timezone.utc) - timedelta(seconds=1),
            reference_id="pack-500",
        )
        # Sequence: pack lookup (apply_effect), subscription lookup.
        db = FakeDB([pack, subscription])

        resolved = await payment_service.resolve_if_due(db, payment)

        assert resolved.status == payment_service.STATUS_SUCCEEDED
        assert resolved.completed_at is not None
        assert subscription.token_balance == 50 + 500

        # A second resolution attempt on an already-SUCCEEDED payment must
        # not re-apply the effect.
        again = await payment_service.resolve_if_due(db, resolved)
        assert again.status == payment_service.STATUS_SUCCEEDED
        assert subscription.token_balance == 50 + 500

    @pytest.mark.asyncio
    async def test_due_succeeds_creates_subscription_when_none_exists(self):
        # A user can reach checkout before their Subscription row exists
        # (e.g. a signup racing this request) — the payment must still
        # credit them instead of silently dropping the tokens.
        pack = _make_pack(pack_id="pack-500", credits=500, bonus=100)
        payment = _make_payment(
            resolves_at=datetime.now(timezone.utc) - timedelta(seconds=1),
            reference_id="pack-500",
            user_id="user-no-sub",
        )
        # Sequence: pack lookup (apply_effect), subscription lookup (None).
        db = CapturingFakeDB([pack, None])

        resolved = await payment_service.resolve_if_due(db, payment)

        assert resolved.status == payment_service.STATUS_SUCCEEDED
        assert len(db.added) == 1
        new_sub = db.added[0]
        assert new_sub.user_id == "user-no-sub"
        assert new_sub.tier == "FREE"
        assert new_sub.token_balance == 600

    @pytest.mark.asyncio
    async def test_due_with_fail_outcome_does_not_apply_effect(self):
        subscription = _make_subscription(token_balance=50)
        payment = _make_payment(
            resolves_at=datetime.now(timezone.utc) - timedelta(seconds=1),
            simulated_outcome="fail",
        )
        db = FakeDB([subscription])

        resolved = await payment_service.resolve_if_due(db, payment)

        assert resolved.status == payment_service.STATUS_FAILED
        assert resolved.completed_at is not None
        assert subscription.token_balance == 50


# ---------------------------------------------------------------------------
# POST /payments/initiate
# ---------------------------------------------------------------------------

class TestInitiateEndpoint:
    def test_unknown_kind_returns_422(self):
        app = _app()
        db = override_app_with_db(app, FakeDB([None]), user=make_authenticated_user())
        try:
            response = make_test_client().post(
                "/payments/initiate",
                json={"kind": "not-a-kind", "reference_id": "x"},
            )
        finally:
            clear_app_overrides(app)

        assert response.status_code == 422
        assert response.json()["detail"]["error"] == "unknown_kind"

    def test_unknown_pack_returns_422(self):
        app = _app()
        override_app_with_db(app, FakeDB([None]), user=make_authenticated_user())
        try:
            response = make_test_client().post(
                "/payments/initiate",
                json={"kind": "credit_pack", "reference_id": "not-a-pack"},
            )
        finally:
            clear_app_overrides(app)

        assert response.status_code == 422
        assert response.json()["detail"]["error"] == "unknown_reference"

    def test_success_returns_pending_with_redirect_url(self):
        app = _app()
        pack = _make_pack()
        # Sequence: pack lookup, in-flight-PENDING lookup (dedup).
        override_app_with_db(app, FakeDB([pack, None]), user=make_authenticated_user())
        try:
            response = make_test_client().post(
                "/payments/initiate",
                json={"kind": "credit_pack", "reference_id": "pack-500"},
            )
        finally:
            clear_app_overrides(app)

        assert response.status_code == 200
        body = response.json()
        assert body["status"] == "PENDING"
        assert body["kind"] == "credit_pack"
        assert body["reference_id"] == "pack-500"
        assert body["amount_in_rupees"] == 1000
        assert body["redirect_url"] == f"/checkout/{body['payment_id']}"


# ---------------------------------------------------------------------------
# GET /payments/{id}/status
# ---------------------------------------------------------------------------

class TestStatusEndpoint:
    def test_missing_payment_returns_404(self):
        app = _app()
        override_app_with_db(app, FakeDB([None]), user=make_authenticated_user())
        try:
            response = make_test_client().get("/payments/does-not-exist/status")
        finally:
            clear_app_overrides(app)

        assert response.status_code == 404

    def test_other_users_payment_returns_404(self):
        app = _app()
        payment = _make_payment(user_id="someone-else")
        override_app_with_db(app, FakeDB([payment]), user=make_authenticated_user())
        try:
            response = make_test_client().get(f"/payments/{payment.id}/status")
        finally:
            clear_app_overrides(app)

        assert response.status_code == 404

    def test_pending_before_due_stays_pending(self):
        app = _app()
        payment = _make_payment(resolves_at=datetime.now(timezone.utc) + timedelta(minutes=5))
        override_app_with_db(app, FakeDB([payment]), user=make_authenticated_user())
        try:
            response = make_test_client().get(f"/payments/{payment.id}/status")
        finally:
            clear_app_overrides(app)

        assert response.status_code == 200
        assert response.json()["status"] == "PENDING"

    def test_due_payment_resolves_to_succeeded_and_credits_pack(self):
        app = _app()
        subscription = _make_subscription(token_balance=0)
        pack = _make_pack(pack_id="pack-500", credits=500, bonus=0)
        payment = _make_payment(
            resolves_at=datetime.now(timezone.utc) - timedelta(seconds=1),
            reference_id="pack-500",
        )
        # Sequence: unlocked lookup, locked lookup, pack lookup
        # (apply_effect), subscription lookup.
        db = FakeDB([payment, payment, pack, subscription])
        override_app_with_db(app, db, user=make_authenticated_user())
        try:
            response = make_test_client().get(f"/payments/{payment.id}/status")
        finally:
            clear_app_overrides(app)

        assert response.status_code == 200
        body = response.json()
        assert body["status"] == "SUCCEEDED"
        assert subscription.token_balance == 500


def _app():
    from app.main import app

    return app
