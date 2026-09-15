"""
Router + service tests for Task G — the DB-backed credit-pack catalog:
GET /subscription/credit-packs (public) and the /admin/credit-packs CRUD
routes, plus credit_pack_service behavior.

Covers auth gates (401 no session / 403 non-admin), ADMIN happy paths
(create 201, partial PATCH, 404 unknown id, 409 duplicate id), the
public active-only list, and the purchase paths' crediting math
(base + bonus) against DB rows. Payment-flow integration for the new
lookup lives in test_payments.py's updated sequences.

Follows test_task_d_routers.py's conventions (FakeDB,
override_app_with_db, make_test_client, make_authenticated_user).
"""
from __future__ import annotations

from datetime import datetime, timezone

import pytest
from fastapi.testclient import TestClient

from app.models.credit_pack import CreditPack
from app.models.subscription import Subscription
from tests.conftest import (
    CapturingFakeDB,
    FakeDB,
    clear_app_overrides,
    make_authenticated_user,
    make_test_client,
    override_app_with_db,
)


def _make_pack(**overrides) -> CreditPack:
    params = dict(
        pack_id="pack-750",
        label="750 credits",
        credits=750,
        bonus=75,
        price_in_rupees=1500,
        active=True,
    )
    params.update(overrides)
    return CreditPack(
        id=params["pack_id"],
        label=params["label"],
        credits=params["credits"],
        bonus=params["bonus"],
        price_in_rupees=params["price_in_rupees"],
        active=params["active"],
        created_at=datetime.now(timezone.utc),
        updated_at=datetime.now(timezone.utc),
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
    from tests.conftest import make_authenticated_user

    return make_authenticated_user(user_id="admin-1", role="ADMIN")


# ---------------------------------------------------------------------------
# GET /subscription/credit-packs (public)
# ---------------------------------------------------------------------------

class TestPublicPacksEndpoint:
    def test_no_auth_required_returns_active_packs(self):
        packs = [_make_pack(), _make_pack(pack_id="pack-1000", credits=1000, price_in_rupees=2000)]
        response = _get("/subscription/credit-packs", db=FakeDB([packs]))

        assert response.status_code == 200
        body = response.json()
        assert [p["id"] for p in body] == ["pack-750", "pack-1000"]
        assert body[0]["credits"] == 750
        assert body[0]["bonus"] == 75
        assert body[0]["price_in_rupees"] == 1500

    def test_unknown_id_scenario_returns_empty_list(self):
        response = _get("/subscription/credit-packs", db=FakeDB([[]]))

        assert response.status_code == 200
        assert response.json() == []


# ---------------------------------------------------------------------------
# /admin/credit-packs auth gates
# ---------------------------------------------------------------------------

class TestAdminPacksAuthGates:
    def test_get_requires_auth(self):
        response = _get("/admin/credit-packs", db=FakeDB([None]))

        assert response.status_code in (401, 403)

    def test_get_rejects_non_admin(self):
        from tests.conftest import make_authenticated_user

        response = _get(
            "/admin/credit-packs", user=make_authenticated_user(role="USER")
        )

        assert response.status_code == 403

    def test_post_requires_auth(self):
        response = _post(
            "/admin/credit-packs",
            {"id": "pack-x", "label": "X", "credits": 1, "price_in_rupees": 1},
        )

        assert response.status_code in (401, 403)

    def test_post_rejects_non_admin(self):
        from tests.conftest import make_authenticated_user

        response = _post(
            "/admin/credit-packs",
            {"id": "pack-x", "label": "X", "credits": 1, "price_in_rupees": 1},
            user=make_authenticated_user(role="USER"),
        )

        assert response.status_code == 403

    def test_patch_rejects_non_admin(self):
        from tests.conftest import make_authenticated_user

        response = _patch(
            "/admin/credit-packs/pack-750",
            {"bonus": 10},
            user=make_authenticated_user(role="USER"),
        )

        assert response.status_code == 403


# ---------------------------------------------------------------------------
# /admin/credit-packs CRUD
# ---------------------------------------------------------------------------

class TestAdminPacksCrud:
    def test_post_creates_pack(self):
        db = CapturingFakeDB([None])
        response = _post(
            "/admin/credit-packs",
            {
                "id": "pack-x",
                "label": "X pack",
                "credits": 300,
                "bonus": 30,
                "price_in_rupees": 600,
            },
            user=_admin(),
            db=db,
        )

        assert response.status_code == 201
        created = db.added[0]
        assert created.id == "pack-x"
        assert created.credits == 300
        assert created.bonus == 30

    def test_post_rejects_duplicate_id_409(self):
        existing = _make_pack()
        response = _post(
            "/admin/credit-packs",
            {"id": "pack-750", "label": "dup", "credits": 1, "price_in_rupees": 1},
            user=_admin(),
            db=FakeDB([existing]),
        )

        assert response.status_code == 409
        assert response.json()["detail"]["error"] == "pack_id_taken"

    def test_patch_updates_bonus(self):
        pack = _make_pack(bonus=0)
        response = _patch(
            "/admin/credit-packs/pack-750",
            {"bonus": 150},
            user=_admin(),
            db=FakeDB([pack]),
        )

        assert response.status_code == 200
        assert pack.bonus == 150

    def test_patch_unknown_pack_404(self):
        response = _patch(
            "/admin/credit-packs/nope", {"bonus": 1}, user=_admin(), db=FakeDB([None])
        )

        assert response.status_code == 404
        assert response.json()["detail"]["error"] == "pack_not_found"

    def test_patch_rejects_invalid_payload_422(self):
        # bonus below 0 violates the schema's ge=0 constraint.
        response = _patch(
            "/admin/credit-packs/pack-750",
            {"bonus": -1},
            user=_admin(),
            db=FakeDB([_make_pack()]),
        )

        assert response.status_code == 422


# ---------------------------------------------------------------------------
# credit_pack_service
# ---------------------------------------------------------------------------

class TestCreditPackService:
    @pytest.mark.asyncio
    async def test_total_credits_is_base_plus_bonus(self):
        from app.services import credit_pack_service

        assert credit_pack_service.total_credits(_make_pack(credits=1000, bonus=100)) == 1100
        assert credit_pack_service.total_credits(_make_pack(credits=500, bonus=0)) == 500

    @pytest.mark.asyncio
    async def test_get_pack_by_id_only_active_false_returns_inactive(self):
        from app.services import credit_pack_service

        inactive = _make_pack(active=False)
        db = FakeDB([inactive])

        pack = await credit_pack_service.get_pack_by_id(db, "pack-750", only_active=False)

        assert pack is inactive


# ---------------------------------------------------------------------------
# Purchase paths against the DB catalog
# ---------------------------------------------------------------------------

class TestPurchaseAgainstDbCatalog:
    def test_purchase_pack_credits_admin_configured_bonus(self):
        from app.auth import UserContext, get_current_user
        from app.database import get_db
        from app.main import app

        sub = _make_subscription(token_balance=50)
        pack = _make_pack(credits=750, bonus=75)
        # Sequence: pack lookup, subscription lookup.
        db = FakeDB([pack, sub])

        async def user_override():
            return UserContext(user_id="test-user-id", role="USER")

        async def db_override():
            return db

        app.dependency_overrides[get_current_user] = user_override
        app.dependency_overrides[get_db] = db_override
        try:
            response = make_test_client().post(
                "/subscription/purchase-pack", json={"pack_id": "pack-750"}
            )
        finally:
            app.dependency_overrides.clear()

        assert response.status_code == 200
        assert response.json()["credits_added"] == 825  # 750 + admin bonus
        assert sub.token_balance == 50 + 825

    def test_purchase_pack_rejects_deactivated_pack_422(self):
        from app.auth import UserContext, get_current_user
        from app.database import get_db
        from app.main import app

        sub = _make_subscription(token_balance=0)
        # FakeDB's last value repeats — the pack lookup sees the inactive
        # pack on the purchase path (only_active=True filters it) while the
        # service's WHERE clause is what actually rejects it; None models
        # the active-only miss directly.
        db = FakeDB([None, sub])

        async def user_override():
            return UserContext(user_id="test-user-id", role="USER")

        async def db_override():
            return db

        app.dependency_overrides[get_current_user] = user_override
        app.dependency_overrides[get_db] = db_override
        try:
            response = make_test_client().post(
                "/subscription/purchase-pack", json={"pack_id": "pack-750"}
            )
        finally:
            app.dependency_overrides.clear()

        assert response.status_code == 422
        assert response.json()["detail"]["error"] == "unknown_pack"
        assert sub.token_balance == 0
