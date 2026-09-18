"""
Router + service tests for TASK-015: GET/PATCH /admin/three-d-chart-config.

Follows test_task_g_credit_packs.py's conventions (FakeDB, CapturingFakeDB,
override_app_with_db, make_test_client, make_authenticated_user, the
_get/_post/_patch/_admin helper set).
"""
from __future__ import annotations

from datetime import datetime, timezone

import pytest

from app.models.three_d_chart_config import ThreeDChartConfig
from app.schemas.three_d_chart import ThreeDChartConfigUpdate
from app.services import three_d_chart_service
from tests.conftest import (
    CapturingFakeDB,
    FakeDB,
    clear_app_overrides,
    make_authenticated_user,
    make_test_client,
    override_app_with_db,
)


def _make_config(*, price_in_rupees: int = 499, duration_days: int = 180) -> ThreeDChartConfig:
    return ThreeDChartConfig(
        id="singleton",
        price_in_rupees=price_in_rupees,
        duration_days=duration_days,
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


def _patch(path: str, json: dict, *, user=None, db=None):
    app = _app()
    override_app_with_db(app, db or FakeDB([None]), user=user)
    try:
        return make_test_client().patch(path, json=json)
    finally:
        clear_app_overrides(app)


def _admin():
    return make_authenticated_user(user_id="admin-1", role="ADMIN")


class TestAdminConfigAuthGates:
    def test_get_requires_auth(self):
        response = _get("/admin/three-d-chart-config", db=FakeDB([None]))

        assert response.status_code in (401, 403)

    def test_get_rejects_non_admin(self):
        response = _get(
            "/admin/three-d-chart-config",
            user=make_authenticated_user(role="USER"),
        )

        assert response.status_code == 403

    def test_patch_requires_auth(self):
        response = _patch("/admin/three-d-chart-config", {"price_in_rupees": 599})

        assert response.status_code in (401, 403)

    def test_patch_rejects_non_admin(self):
        response = _patch(
            "/admin/three-d-chart-config",
            {"price_in_rupees": 599},
            user=make_authenticated_user(role="USER"),
        )

        assert response.status_code == 403


class TestAdminConfigCrud:
    def test_get_returns_existing_config(self):
        config = _make_config(price_in_rupees=499, duration_days=180)
        db = FakeDB([config])

        response = _get("/admin/three-d-chart-config", db=db, user=_admin())

        assert response.status_code == 200
        body = response.json()
        assert body["price_in_rupees"] == 499
        assert body["duration_days"] == 180
        assert body["id"] == "singleton"

    def test_patch_updates_only_provided_fields(self):
        config = _make_config(price_in_rupees=499, duration_days=180)
        db = CapturingFakeDB([config])

        response = _patch(
            "/admin/three-d-chart-config",
            {"price_in_rupees": 599},
            db=db,
            user=_admin(),
        )

        assert response.status_code == 200
        body = response.json()
        assert body["price_in_rupees"] == 599
        assert body["duration_days"] == 180

    def test_patch_creates_row_when_none_exists_yet(self):
        db = CapturingFakeDB([None])

        response = _patch(
            "/admin/three-d-chart-config",
            {"price_in_rupees": 599, "duration_days": 90},
            db=db,
            user=_admin(),
        )

        assert response.status_code == 200
        body = response.json()
        assert body["price_in_rupees"] == 599
        assert body["duration_days"] == 90
        assert len(db.added) == 1

    def test_patch_rejects_invalid_values(self):
        config = _make_config()
        db = FakeDB([config])

        response = _patch(
            "/admin/three-d-chart-config",
            {"price_in_rupees": -1},
            db=db,
            user=_admin(),
        )

        assert response.status_code == 422


class TestUpdateConfigService:
    @pytest.mark.asyncio
    async def test_partial_update_only_touches_provided_fields(self):
        config = _make_config(price_in_rupees=499, duration_days=180)
        db = CapturingFakeDB([config])

        updated = await three_d_chart_service.update_config(
            db, config, ThreeDChartConfigUpdate(duration_days=365)
        )

        assert updated.price_in_rupees == 499
        assert updated.duration_days == 365

    @pytest.mark.asyncio
    async def test_persists_unpersisted_default_via_add(self):
        default_config = ThreeDChartConfig(
            id="singleton", price_in_rupees=499, duration_days=180
        )
        db = CapturingFakeDB([None])

        updated = await three_d_chart_service.update_config(
            db, default_config, ThreeDChartConfigUpdate(price_in_rupees=599)
        )

        assert updated.price_in_rupees == 599
        assert default_config in db.added
