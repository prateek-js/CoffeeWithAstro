"""
Router + service tests for the admin-configurable consultation packages:
/admin/consultation-packages CRUD + reorder.

Follows test_task_g_credit_packs.py's conventions (FakeDB,
override_app_with_db, make_test_client, make_authenticated_user).
"""
from __future__ import annotations

from datetime import datetime, timezone

import pytest

from app.models.consultation_package import ConsultationPackage
from tests.conftest import (
    CapturingFakeDB,
    FakeDB,
    clear_app_overrides,
    make_authenticated_user,
    make_test_client,
    override_app_with_db,
)

BASE = "/admin/consultation-packages"


class TrackingDB(CapturingFakeDB):
    """CapturingFakeDB that also records deletes and commits."""

    def __init__(self, returns):
        super().__init__(returns)
        self.deleted: list = []
        self.commits = 0

    async def delete(self, obj):
        self.deleted.append(obj)

    async def commit(self):
        self.commits += 1


def _make_pkg(pkg_id="general-phone", sort_order=0, **overrides) -> ConsultationPackage:
    params = dict(
        title="General Consultation on Phone",
        price_inr=250,
        duration="15-20 min phone call",
        scope="Single focus area",
        summary="Focused guidance.",
        includes=["Direct phone consultation"],
    )
    params.update(overrides)
    return ConsultationPackage(
        id=pkg_id,
        sort_order=sort_order,
        created_at=datetime.now(timezone.utc),
        updated_at=datetime.now(timezone.utc),
        **params,
    )


def _valid_body(**overrides) -> dict:
    body = dict(
        title="Quick Chat",
        price_inr=275,
        duration="10 min",
        scope="One question",
        summary="A short call.",
        includes=["Call"],
    )
    body.update(overrides)
    return body


def _admin():
    return make_authenticated_user(user_id="admin-1", role="ADMIN")


def _call(method: str, path: str, *, json=None, user=None, db=None):
    from app.main import app

    override_app_with_db(app, db or FakeDB([None]), user=user)
    try:
        client = make_test_client()
        if json is None:
            return client.request(method, path)
        return client.request(method, path, json=json)
    finally:
        clear_app_overrides(app)


# ---------------------------------------------------------------------------
# Auth gates
# ---------------------------------------------------------------------------

class TestAuthGates:
    def test_every_route_requires_auth(self):
        calls = [
            ("GET", BASE, None),
            ("POST", BASE, _valid_body()),
            ("PATCH", f"{BASE}/x", {"price_inr": 1}),
            ("DELETE", f"{BASE}/x", None),
            ("PUT", f"{BASE}/order", {"ids": []}),
        ]
        for method, path, body in calls:
            response = _call(method, path, json=body)
            assert response.status_code in (401, 403), (method, path)

    def test_every_route_rejects_non_admin(self):
        user = make_authenticated_user(role="USER")
        calls = [
            ("GET", BASE, None),
            ("POST", BASE, _valid_body()),
            ("PATCH", f"{BASE}/x", {"price_inr": 1}),
            ("DELETE", f"{BASE}/x", None),
            ("PUT", f"{BASE}/order", {"ids": []}),
        ]
        for method, path, body in calls:
            response = _call(method, path, json=body, user=user)
            assert response.status_code == 403, (method, path)


# ---------------------------------------------------------------------------
# CRUD
# ---------------------------------------------------------------------------

class TestCrud:
    def test_list_returns_rows_in_order(self):
        rows = [_make_pkg("a", 0), _make_pkg("b", 1, price_inr=502)]
        response = _call("GET", BASE, user=_admin(), db=FakeDB([rows]))

        assert response.status_code == 200
        body = response.json()
        assert [p["id"] for p in body] == ["a", "b"]
        assert body[1]["price_inr"] == 502
        assert body[0]["sort_order"] == 0

    def test_post_creates_with_generated_id_and_next_sort_order(self):
        db = TrackingDB([4])
        response = _call("POST", BASE, json=_valid_body(), user=_admin(), db=db)

        assert response.status_code == 201
        created = db.added[0]
        assert created.id.startswith("pkg-")
        assert len(created.id) == len("pkg-") + 8
        assert created.sort_order == 5
        assert created.price_inr == 275
        assert response.json()["id"] == created.id

    def test_post_first_card_gets_sort_order_zero(self):
        db = TrackingDB([None])
        response = _call("POST", BASE, json=_valid_body(), user=_admin(), db=db)

        assert response.status_code == 201
        assert db.added[0].sort_order == 0

    def test_post_drops_blank_include_lines(self):
        db = TrackingDB([None])
        _call(
            "POST",
            BASE,
            json=_valid_body(includes=["  ", "Call", ""]),
            user=_admin(),
            db=db,
        )

        assert db.added[0].includes == ["Call"]

    def test_post_rejects_invalid_payloads_422(self):
        bad_bodies = [
            _valid_body(price_inr=-1),
            _valid_body(price_inr=250.5),
            _valid_body(title="   "),
            _valid_body(duration=""),
            _valid_body(scope=" "),
            _valid_body(summary=""),
        ]
        for body in bad_bodies:
            db = TrackingDB([None])
            response = _call("POST", BASE, json=body, user=_admin(), db=db)
            assert response.status_code == 422, body
            assert db.added == []

    def test_patch_changes_only_the_given_field(self):
        pkg = _make_pkg(price_inr=250)
        response = _call(
            "PATCH",
            f"{BASE}/general-phone",
            json={"price_inr": 275},
            user=_admin(),
            db=FakeDB([pkg]),
        )

        assert response.status_code == 200
        assert pkg.price_inr == 275
        assert pkg.title == "General Consultation on Phone"
        assert response.json()["price_inr"] == 275

    def test_patch_unknown_id_404(self):
        response = _call(
            "PATCH",
            f"{BASE}/nope",
            json={"price_inr": 1},
            user=_admin(),
            db=FakeDB([None]),
        )

        assert response.status_code == 404
        assert response.json()["detail"]["error"] == "package_not_found"

    def test_patch_rejects_negative_price_422(self):
        response = _call(
            "PATCH",
            f"{BASE}/general-phone",
            json={"price_inr": -5},
            user=_admin(),
            db=FakeDB([_make_pkg()]),
        )

        assert response.status_code == 422

    def test_delete_removes_row_204(self):
        pkg = _make_pkg()
        db = TrackingDB([pkg])
        response = _call("DELETE", f"{BASE}/general-phone", user=_admin(), db=db)

        assert response.status_code == 204
        assert db.deleted == [pkg]

    def test_delete_unknown_id_404(self):
        db = TrackingDB([None])
        response = _call("DELETE", f"{BASE}/nope", user=_admin(), db=db)

        assert response.status_code == 404
        assert response.json()["detail"]["error"] == "package_not_found"
        assert db.deleted == []


# ---------------------------------------------------------------------------
# Reorder
# ---------------------------------------------------------------------------

class TestReorder:
    def _rows(self):
        return [_make_pkg("a", 0), _make_pkg("b", 1), _make_pkg("c", 2)]

    def test_reorder_reassigns_sort_order_and_returns_new_order(self):
        rows = self._rows()
        db = TrackingDB([rows])
        response = _call(
            "PUT", f"{BASE}/order", json={"ids": ["c", "a", "b"]}, user=_admin(), db=db
        )

        assert response.status_code == 200
        assert [p["id"] for p in response.json()] == ["c", "a", "b"]
        assert {r.id: r.sort_order for r in rows} == {"c": 0, "a": 1, "b": 2}
        assert db.commits == 1

    def test_reorder_rejects_missing_extra_and_duplicate_ids(self):
        bad_orders = [
            ["a", "b"],
            ["a", "b", "c", "d"],
            ["a", "a", "b"],
            [],
        ]
        for ids in bad_orders:
            rows = self._rows()
            db = TrackingDB([rows])
            response = _call(
                "PUT", f"{BASE}/order", json={"ids": ids}, user=_admin(), db=db
            )
            assert response.status_code == 400, ids
            assert response.json()["detail"]["error"] == "invalid_order"
            assert {r.id: r.sort_order for r in rows} == {"a": 0, "b": 1, "c": 2}
            assert db.commits == 0


# ---------------------------------------------------------------------------
# Real-session regression: FakeDB never flushes, so it cannot see attributes
# expired by the SQL-side `updated_at` onupdate.
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_reorder_returns_rows_whose_response_fields_are_loaded():
    from sqlalchemy import text
    from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine
    from sqlalchemy.orm import sessionmaker

    from app.schemas.consultation_package import ConsultationPackageResponse
    from app.services import consultation_package_service as service

    engine = create_async_engine("sqlite+aiosqlite://")
    try:
        async with engine.begin() as conn:
            # Raw DDL: the ARRAY column type is Postgres-only, so SQLite gets a TEXT stand-in.
            await conn.execute(
                text(
                    'CREATE TABLE consultation_packages (id TEXT PRIMARY KEY, title TEXT, '
                    '"priceInr" INT, "sortOrder" INT, duration TEXT, scope TEXT, summary TEXT, '
                    'includes TEXT, "createdAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP, '
                    '"updatedAt" TIMESTAMP)'
                )
            )
            for position, pkg_id in enumerate("abc"):
                await conn.execute(
                    text(
                        "INSERT INTO consultation_packages VALUES "
                        f"('{pkg_id}', 't', 1, {position}, 'd', 's', 'sum', '[]', "
                        "CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)"
                    )
                )

        session_factory = sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
        async with session_factory() as db:
            ordered = await service.reorder_packages(db, ["c", "a", "b"])

            assert [pkg.id for pkg in ordered] == ["c", "a", "b"]
            assert [pkg.sort_order for pkg in ordered] == [0, 1, 2]
            for pkg in ordered:
                # Serializing touches updated_at; it must not lazy-load.
                assert pkg.updated_at is not None
                assert pkg.created_at is not None
    finally:
        await engine.dispose()
