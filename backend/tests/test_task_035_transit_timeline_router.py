"""
Router tests for TASK-035: GET /transit-timeline/access/{kundli_id},
GET/PATCH /admin/transit-timeline-config.

Covers the 404-before-403 ownership check (mirroring chart.py's
convention), the 200 response shape for a free user with no grant / an
active grant / a Premium user, and the admin-only gate on the config
endpoints.

Deliberate clone of test_task_014_three_d_chart_access.py's conventions
(FakeDB, override_app_with_db, make_test_client, make_authenticated_user),
with the FakeDB scripts corrected for `get_subscription_tier`'s
users-role lookup (added by ba87ac6, whose FakeResult lacks fetchone so
the role query consumes one scripted slot and resolves to non-admin).
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from app.models.kundli import Kundli
from app.models.subscription import Subscription
from app.models.transit_timeline_access import TransitTimelineAccess
from app.models.transit_timeline_config import TransitTimelineConfig
from tests.conftest import (
    FakeDB,
    clear_app_overrides,
    make_authenticated_user,
    make_test_client,
    override_app_with_db,
)


def _make_kundli(*, kundli_id: str = "k-1", user_id: str = "test-user-id") -> Kundli:
    return Kundli(
        id=kundli_id,
        user_id=user_id,
        name="Test Kundli",
        date_of_birth=datetime(1990, 1, 1, tzinfo=timezone.utc),
        time_of_birth="12:00",
        place_of_birth="Delhi",
        created_at=datetime.now(timezone.utc),
        updated_at=datetime.now(timezone.utc),
    )


def _make_subscription(*, user_id: str = "test-user-id", tier: str = "FREE") -> Subscription:
    return Subscription(
        id=f"sub-{user_id}",
        user_id=user_id,
        tier=tier,
        token_balance=0,
        free_questions_used=0,
        started_at=datetime.now(timezone.utc),
        expires_at=None,
    )


def _make_access(
    *,
    user_id: str = "test-user-id",
    kundli_id: str = "k-1",
    expires_at: datetime | None = None,
    active: bool = True,
) -> TransitTimelineAccess:
    return TransitTimelineAccess(
        id="access-1",
        user_id=user_id,
        kundli_id=kundli_id,
        purchased_at=datetime.now(timezone.utc),
        expires_at=expires_at or (datetime.now(timezone.utc) + timedelta(days=180)),
        active=active,
    )


def _make_config(*, price_in_rupees: int = 299, duration_days: int = 180) -> TransitTimelineConfig:
    return TransitTimelineConfig(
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


class TestOwnershipGate:
    def test_missing_kundli_returns_404(self):
        response = _get(
            "/transit-timeline/access/nope",
            db=FakeDB([None]),
            user=make_authenticated_user(),
        )

        assert response.status_code == 404

    def test_non_owner_returns_403(self):
        kundli = _make_kundli(user_id="someone-else")
        response = _get(
            "/transit-timeline/access/k-1",
            db=FakeDB([kundli]),
            user=make_authenticated_user(user_id="test-user-id"),
        )

        assert response.status_code == 403


class TestAccessResponse:
    def test_free_user_no_grant(self):
        kundli = _make_kundli()
        subscription = _make_subscription(tier="FREE")
        config = _make_config(price_in_rupees=299, duration_days=180)
        # Call order: Kundli lookup, users-role lookup, Subscription
        # lookup, access-row lookup, config lookup.
        db = FakeDB([kundli, None, subscription, None, config])

        response = _get(
            "/transit-timeline/access/k-1",
            db=db,
            user=make_authenticated_user(),
        )

        assert response.status_code == 200
        body = response.json()
        assert body == {
            "hasAccess": False,
            "expiresAt": None,
            "priceInRupees": 299,
            "durationDays": 180,
            "isPremium": False,
        }

    def test_free_user_with_active_grant(self):
        kundli = _make_kundli()
        subscription = _make_subscription(tier="FREE")
        expires_at = datetime.now(timezone.utc) + timedelta(days=30)
        access = _make_access(expires_at=expires_at)
        config = _make_config()
        db = FakeDB([kundli, None, subscription, access, config])

        response = _get(
            "/transit-timeline/access/k-1",
            db=db,
            user=make_authenticated_user(),
        )

        assert response.status_code == 200
        body = response.json()
        assert body["hasAccess"] is True
        assert body["isPremium"] is False
        assert body["expiresAt"] is not None

    def test_free_user_with_expired_grant(self):
        kundli = _make_kundli()
        subscription = _make_subscription(tier="FREE")
        access = _make_access(expires_at=datetime.now(timezone.utc) - timedelta(days=1))
        config = _make_config()
        db = FakeDB([kundli, None, subscription, access, config])

        response = _get(
            "/transit-timeline/access/k-1",
            db=db,
            user=make_authenticated_user(),
        )

        assert response.status_code == 200
        body = response.json()
        assert body["hasAccess"] is False
        assert body["expiresAt"] is None

    def test_premium_user_without_grant_row(self):
        kundli = _make_kundli()
        subscription = _make_subscription(tier="PREMIUM")
        config = _make_config()
        db = FakeDB([kundli, None, subscription, None, config])

        response = _get(
            "/transit-timeline/access/k-1",
            db=db,
            user=make_authenticated_user(),
        )

        assert response.status_code == 200
        body = response.json()
        assert body["hasAccess"] is True
        assert body["isPremium"] is True
        assert body["expiresAt"] is None


class TestAdminConfigEndpoints:
    def test_get_config_requires_admin(self):
        response = _get(
            "/admin/transit-timeline-config",
            db=FakeDB([_make_config()]),
            user=make_authenticated_user(role="USER"),
        )

        assert response.status_code == 403

    def test_get_config_returns_singleton(self):
        config = _make_config(price_in_rupees=399, duration_days=90)
        response = _get(
            "/admin/transit-timeline-config",
            db=FakeDB([config]),
            user=make_authenticated_user(role="ADMIN"),
        )

        assert response.status_code == 200
        body = response.json()
        assert body["price_in_rupees"] == 399
        assert body["duration_days"] == 90

    def test_patch_config_updates_and_persists(self):
        config = _make_config()
        response = _patch(
            "/admin/transit-timeline-config",
            {"price_in_rupees": 349},
            db=FakeDB([config]),
            user=make_authenticated_user(role="ADMIN"),
        )

        assert response.status_code == 200
        body = response.json()
        assert body["price_in_rupees"] == 349
        assert body["duration_days"] == 180
