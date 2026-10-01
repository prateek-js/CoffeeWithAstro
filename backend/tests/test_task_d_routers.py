"""
Router tests for Task D — GET /subscription/plans (public) and the
/admin/subscription-plans + /admin/discount-codes CRUD routes.

Covers auth gates (401 no session / 403 non-admin), ADMIN happy paths,
404 on unknown ids, and the payments router's 422 invalid_discount_code
mapping. Service-level behavior lives in test_task_d_subscriptions.py.

Follows conftest.py's shared fixture conventions (FakeDB,
override_app_with_db, make_test_client, make_authenticated_user).
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

import pytest

from app.models.discount_code import DiscountCode
from app.models.subscription_plan import SubscriptionPlan
from tests.conftest import (
    FakeDB,
    clear_app_overrides,
    make_authenticated_user,
    make_test_client,
    override_app_with_db,
)


def _make_plan(**overrides) -> SubscriptionPlan:
    params = dict(
        plan_id="plan-1",
        slug="monthly",
        name="Monthly",
        cadence="MONTHLY",
        duration_days=30,
        price_in_rupees=499,
        active=True,
    )
    params.update(overrides)
    return SubscriptionPlan(
        id=params["plan_id"],
        slug=params["slug"],
        name=params["name"],
        cadence=params["cadence"],
        duration_days=params["duration_days"],
        price_in_rupees=params["price_in_rupees"],
        active=params["active"],
        created_at=datetime.now(timezone.utc),
        updated_at=datetime.now(timezone.utc),
    )


def _make_discount(**overrides) -> DiscountCode:
    params = dict(
        code_id="disc-1",
        code="ASTRO10",
        discount_type="PERCENT",
        discount_value=10,
        max_redemptions=5,
        redeemed_count=0,
        active=True,
        expires_at=None,
    )
    params.update(overrides)
    return DiscountCode(
        id=params["code_id"],
        code=params["code"],
        discount_type=params["discount_type"],
        discount_value=params["discount_value"],
        max_redemptions=params["max_redemptions"],
        redeemed_count=params["redeemed_count"],
        active=params["active"],
        expires_at=params["expires_at"],
        created_at=datetime.now(timezone.utc),
        updated_at=datetime.now(timezone.utc),
    )


def _app():
    from app.main import app

    return app


def _get(path: str, *, user=None, db=None):
    app = _app()
    override_app_with_db(app, db or FakeDB([None]), user=user)
    try:
        return make_test_client().get(path)
    finally:
        clear_app_overrides(app)


def _post(path: str, json: dict, *, user=None, db=None):
    app = _app()
    override_app_with_db(app, db or FakeDB([None]), user=user)
    try:
        return make_test_client().post(path, json=json)
    finally:
        clear_app_overrides(app)


def _patch(path: str, json: dict, *, user=None, db=None):
    app = _app()
    override_app_with_db(app, db or FakeDB([None]), user=user)
    try:
        return make_test_client().patch(path, json=json)
    finally:
        clear_app_overrides(app)


def _admin():
    return make_authenticated_user(user_id="admin-1", role="ADMIN")


# ---------------------------------------------------------------------------
# GET /subscription/plans (public)
# ---------------------------------------------------------------------------

class TestPublicPlansEndpoint:
    def test_no_auth_required_and_returns_active_plans(self):
        plans = [_make_plan(), _make_plan(slug="yearly", price_in_rupees=4499)]
        response = _get("/subscription/plans", db=FakeDB([plans]))

        assert response.status_code == 200
        body = response.json()
        assert [p["slug"] for p in body] == ["monthly", "yearly"]
        assert body[0]["price_in_rupees"] == 499
        assert body[0]["duration_days"] == 30

    def test_returns_empty_list_when_no_active_plans(self):
        response = _get("/subscription/plans", db=FakeDB([[]]))

        assert response.status_code == 200
        assert response.json() == []

    def test_public_plans_query_filters_on_active(self):
        # FakeDB doesn't evaluate WHERE clauses — assert the active-only
        # filter is present in the compiled SQL backing the endpoint.
        app = _app()
        db = FakeDB([[]])
        override_app_with_db(app, db, user=make_authenticated_user())
        try:
            response = make_test_client().get("/subscription/plans")
        finally:
            clear_app_overrides(app)

        assert response.status_code == 200
        where = str(db.statements[0]).split("WHERE", 1)[1] if "WHERE" in str(db.statements[0]) else ""
        assert "subscription_plans.active" in where


# ---------------------------------------------------------------------------
# /admin/subscription-plans
# ---------------------------------------------------------------------------

class TestAdminPlanAuth:
    def test_list_requires_session_401(self):
        app = _app()
        try:
            response = make_test_client().get("/admin/subscription-plans")
        finally:
            clear_app_overrides(app)
        assert response.status_code == 401

    def test_list_rejects_non_admin_403(self):
        response = _get(
            "/admin/subscription-plans", user=make_authenticated_user(role="USER")
        )
        assert response.status_code == 403

    def test_create_rejects_non_admin_403(self):
        response = _post(
            "/admin/subscription-plans",
            json={"slug": "x", "name": "X", "cadence": "MONTHLY",
                  "duration_days": 30, "price_in_rupees": 499},
            user=make_authenticated_user(role="USER"),
        )
        assert response.status_code == 403

    def test_patch_rejects_non_admin_403(self):
        response = _patch(
            "/admin/subscription-plans/plan-1",
            json={"active": False},
            user=make_authenticated_user(role="USER"),
        )
        assert response.status_code == 403


class TestAdminPlanCrud:
    def test_admin_lists_all_plans(self):
        plans = [_make_plan(), _make_plan(active=False)]
        response = _get(
            "/admin/subscription-plans",
            user=make_authenticated_user(user_id="admin-1", role="ADMIN"),
            db=FakeDB([plans]),
        )
        assert response.status_code == 200
        assert len(response.json()) == 2

    def test_admin_creates_plan_201(self):
        from tests.conftest import CapturingFakeDB

        db = CapturingFakeDB([None])
        response = _post(
            "/admin/subscription-plans",
            json={
                "slug": "quarterly",
                "name": "Quarterly",
                "cadence": "QUARTERLY",
                "duration_days": 90,
                "price_in_rupees": 1299,
                "active": True,
            },
            user=make_authenticated_user(user_id="admin-1", role="ADMIN"),
            db=db,
        )

        assert response.status_code == 201
        body = response.json()
        assert body["slug"] == "quarterly"
        assert body["price_in_rupees"] == 1299

    def test_admin_creates_plan_rejects_invalid_cadence_422(self):
        response = _post(
            "/admin/subscription-plans",
            json={
                "slug": "weird",
                "name": "Weird",
                "cadence": "WEEKLY",
                "duration_days": 7,
                "price_in_rupees": 99,
            },
            user=make_authenticated_user(user_id="admin-1", role="ADMIN"),
        )
        assert response.status_code == 422

    def test_admin_patches_plan(self):
        plan = _make_plan(price_in_rupees=499)
        response = _patch(
            "/admin/subscription-plans/plan-1",
            json={"price_in_rupees": 599, "active": False},
            user=make_authenticated_user(user_id="admin-1", role="ADMIN"),
            db=FakeDB([plan]),
        )

        assert response.status_code == 200
        body = response.json()
        assert body["price_in_rupees"] == 599
        assert body["active"] is False

    def test_patch_unknown_plan_404(self):
        response = _patch(
            "/admin/subscription-plans/missing",
            json={"active": False},
            user=make_authenticated_user(user_id="admin-1", role="ADMIN"),
            db=FakeDB([None]),
        )
        assert response.status_code == 404
        assert response.json()["detail"]["error"] == "plan_not_found"


# ---------------------------------------------------------------------------
# /admin/discount-codes
# ---------------------------------------------------------------------------

class TestAdminDiscountAuth:
    def test_list_requires_session_401(self):
        app = _app()
        try:
            response = make_test_client().get("/admin/discount-codes")
        finally:
            clear_app_overrides(app)
        assert response.status_code == 401

    def test_list_rejects_non_admin_403(self):
        response = _get(
            "/admin/discount-codes", user=make_authenticated_user(role="USER")
        )
        assert response.status_code == 403

    def test_create_rejects_non_admin_403(self):
        response = _post(
            "/admin/discount-codes",
            json={"code": "X", "discount_type": "PERCENT", "discount_value": 10},
            user=make_authenticated_user(role="USER"),
        )
        assert response.status_code == 403


class TestAdminDiscountCrud:
    def test_admin_lists_codes(self):
        codes = [_make_discount(), _make_discount(code_id="disc-2", code="B")]
        response = _get(
            "/admin/discount-codes",
            user=make_authenticated_user(user_id="admin-1", role="ADMIN"),
            db=FakeDB([codes]),
        )
        assert response.status_code == 200
        assert [c["code"] for c in response.json()] == ["ASTRO10", "B"]

    def test_admin_creates_percent_code_201(self):
        from tests.conftest import CapturingFakeDB

        response = _post(
            "/admin/discount-codes",
            json={
                "code": "astro20",
                "discount_type": "PERCENT",
                "discount_value": 20,
                "max_redemptions": 100,
                "active": True,
            },
            user=make_authenticated_user(user_id="admin-1", role="ADMIN"),
            db=CapturingFakeDB([None]),
        )

        assert response.status_code == 201
        body = response.json()
        assert body["code"] == "ASTRO20"  # normalized uppercase
        assert body["redeemed_count"] == 0

    def test_admin_creates_code_rejects_percent_out_of_range_422(self):
        response = _post(
            "/admin/discount-codes",
            json={
                "code": "TOOBIG",
                "discount_type": "PERCENT",
                "discount_value": 150,
            },
            user=make_authenticated_user(user_id="admin-1", role="ADMIN"),
        )
        assert response.status_code == 422

    def test_admin_creates_code_rejects_non_positive_value_422(self):
        response = _post(
            "/admin/discount-codes",
            json={
                "code": "ZERO",
                "discount_type": "FIXED_AMOUNT",
                "discount_value": 0,
            },
            user=make_authenticated_user(user_id="admin-1", role="ADMIN"),
        )
        assert response.status_code == 422

    def test_admin_patches_code(self):
        discount = _make_discount(active=True)
        response = _patch(
            "/admin/discount-codes/disc-1",
            json={"active": False, "max_redemptions": 10},
            user=make_authenticated_user(user_id="admin-1", role="ADMIN"),
            db=FakeDB([discount]),
        )

        assert response.status_code == 200
        body = response.json()
        assert body["active"] is False
        assert body["max_redemptions"] == 10
        assert body["code"] == "ASTRO10"  # code itself not patchable

    def test_patch_unknown_code_404(self):
        response = _patch(
            "/admin/discount-codes/missing",
            json={"active": False},
            user=make_authenticated_user(user_id="admin-1", role="ADMIN"),
            db=FakeDB([None]),
        )
        assert response.status_code == 404
        assert response.json()["detail"]["error"] == "discount_code_not_found"


# ---------------------------------------------------------------------------
# POST /payments/initiate — invalid discount code → 422
# ---------------------------------------------------------------------------

class TestInitiateInvalidDiscountCode:
    @pytest.mark.parametrize(
        "reason,code_setup",
        [
            ("not_found", None),
            ("inactive", dict(active=False)),
            ("exhausted", dict(max_redemptions=1, redeemed_count=1)),
        ],
    )
    def test_invalid_discount_code_returns_422_with_reason(self, reason, code_setup):
        from app.services.payment_service import UnknownReferenceError  # noqa: F401

        plan = _make_plan()
        discount = _make_discount(**code_setup) if code_setup else None
        # Sequence: plan lookup (validate_and_price), in-flight-PENDING
        # lookup (dedup), discount lookup.
        db = FakeDB([plan, None, discount])
        response = _post(
            "/payments/initiate",
            json={
                "kind": "subscription_plan",
                "reference_id": "monthly",
                "discount_code": "ASTRO10",
            },
            user=make_authenticated_user(),
            db=db,
        )

        assert response.status_code == 422
        detail = response.json()["detail"]
        assert detail["error"] == "invalid_discount_code"
        assert detail["reason"] == reason

    def test_initiate_with_discount_on_unknown_plan_fails_plan_first(self):
        db = FakeDB([None, None])
        response = _post(
            "/payments/initiate",
            json={
                "kind": "subscription_plan",
                "reference_id": "ghost",
                "discount_code": "ASTRO10",
            },
            user=make_authenticated_user(),
            db=db,
        )

        # Plan validation happens before the discount lookup.
        assert response.status_code == 422
        assert response.json()["detail"]["error"] == "unknown_reference"

    def test_initiate_success_with_discount_returns_reduced_amount(self):
        plan = _make_plan(price_in_rupees=499)
        discount = _make_discount(discount_type="PERCENT", discount_value=20)
        # Sequence: plan lookup, in-flight-PENDING lookup (dedup), discount lookup.
        db = FakeDB([plan, None, discount])
        response = _post(
            "/payments/initiate",
            json={
                "kind": "subscription_plan",
                "reference_id": "monthly",
                "discount_code": "astro20",
            },
            user=make_authenticated_user(),
            db=db,
        )

        assert response.status_code == 200
        body = response.json()
        assert body["amount_in_rupees"] == 499 - (499 * 20) // 100  # 399
        assert body["discount_code"] == "ASTRO20"
        assert body["redirect_url"] == f"/checkout/{body['payment_id']}"
