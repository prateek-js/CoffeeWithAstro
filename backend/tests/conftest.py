"""Shared pytest fixtures and helpers for the CoffeeWithAstro backend suite.

Extracted 2026-09-09 (codebase review, recommendation #3) from six test
files that each re-declared near-identical copies of the same fixtures:
``_override_authenticated_user`` (6 copies), the
``_setup_overrides``/``_clear_overrides`` dependency-override pair
(5 byte-similar copies + a sequence-returning variant in test_synastry.py),
``_make_kundli`` (5 copies), and ``_make_db``/``_make_mock_db_session``
mock-AsyncSession factories (test_chart_service.py's version, which
returns kundli on the first ``execute`` and the cached chart afterwards).

New tests should prefer the fixtures; existing files migrate opportunistically.
"""

from __future__ import annotations

from unittest.mock import AsyncMock, MagicMock

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.auth import UserContext, get_current_user
from app.database import get_db

TEST_USER_ID = "test-user-id"
TEST_USER_ROLE = "USER"


def make_authenticated_user(
    user_id: str = TEST_USER_ID, role: str = TEST_USER_ROLE
) -> UserContext:
    """The stand-in ``UserContext`` returned by the auth override."""
    return UserContext(user_id=user_id, role=role)


def make_kundli(
    kundli_id: str = "k-a",
    owner: str = TEST_USER_ID,
    **extra,
):
    """A mock Kundli row with ``id``/``user_id`` set (plus any extra attrs).

    The extra-attrs escape hatch keeps test-specific fields (birth data,
    lat/lon, name) out of the shared helper's signature.
    """
    kundli = MagicMock()
    kundli.id = kundli_id
    kundli.user_id = owner
    for key, value in extra.items():
        setattr(kundli, key, value)
    return kundli


class FakeResult:
    """Result of ``db.execute``: models ``scalar_one_or_none`` and the
    ``scalars().all()`` chain used by list-returning queries."""

    def __init__(self, value):
        self._value = value

    def scalar_one_or_none(self):
        return self._value

    def scalars(self):
        return self

    def all(self):
        return list(self._value) if self._value is not None else []


class _FakeSavepoint:
    """``async with db.begin_nested()``: raises the scripted write error on
    exit, like a flush hitting a constraint violation inside the SAVEPOINT."""

    def __init__(self, db):
        self._db = db

    async def __aenter__(self):
        return self

    async def __aexit__(self, exc_type, exc, tb):
        self._db.savepoints_used += 1
        if exc_type is None and self._db.write_error is not None:
            raise self._db.write_error
        return False


class FakeDB:
    """Minimal AsyncSession stand-in with a scripted return sequence.

    Each ``execute`` call pops the next value from ``returns``; the LAST
    value repeats for any further calls (so a single-value script behaves
    like the old always-return fixtures, and a two-value script models
    kundli-lookup-then-cache-lookup without call-count bookkeeping).
    """

    def __init__(self, returns):
        self._returns = list(returns)
        self._calls = 0
        self.statements: list = []
        self.rollbacks = 0
        self.savepoints_used = 0
        # Scripted constraint violation: raised on SAVEPOINT exit when a
        # savepoint wraps the write, otherwise by the bare ``commit()``.
        self.write_error: Exception | None = None

    async def execute(self, stmt, *args, **kwargs):
        self.statements.append(stmt)
        idx = min(self._calls, len(self._returns) - 1)
        self._calls += 1
        return FakeResult(self._returns[idx])

    async def commit(self):
        if self.write_error is not None and self.savepoints_used == 0:
            raise self.write_error

    async def rollback(self):
        self.rollbacks += 1

    def begin_nested(self):
        return _FakeSavepoint(self)

    def add(self, obj):
        return None

    async def refresh(self, obj):
        return None


def make_fake_db(*returns):
    """FakeDB over a return script: ``make_fake_db(kundli)`` or
    ``make_fake_db(kundli, None)`` for lookup-then-cache."""
    return FakeDB(list(returns))


class CapturingFakeDB(FakeDB):
    """FakeDB that records ``add``ed objects so a test can assert on
    freshly-created rows (e.g. payment_service's new-Subscription path).

    ``refresh`` emulates the DB round-trip for created rows: created_at/
    updated_at carry ``server_default=func.now()``, so a real flush+refresh
    hands back current timestamps (without this, response serialization of
    newly-created rows sees None and 500s)."""

    def __init__(self, returns):
        super().__init__(returns)
        self.added: list = []

    def add(self, obj):
        self.added.append(obj)

    async def refresh(self, obj):
        from datetime import datetime, timezone

        now = datetime.now(timezone.utc)
        for field in ("created_at", "updated_at"):
            if getattr(obj, field, None) is None:
                setattr(obj, field, now)


def override_app_dependencies(
    app: FastAPI,
    kundli=None,
    user: UserContext | None = None,
) -> FakeDB:
    """Wire ``get_db``/``get_current_user`` overrides onto the FastAPI app.

    ``kundli`` is the single scripted return for every ``scalar_one_or_none``
    call (pass a FakeDB via ``override_db`` instead when the test needs a
    multi-return sequence — e.g. kundli-then-cache lookups).

    Returns the FakeDB so the test can inspect calls if needed.
    """
    db = FakeDB([kundli])
    override_app_with_db(app, db, user=user)
    return db


def override_app_with_db(
    app: FastAPI,
    db: FakeDB,
    user: UserContext | None = None,
) -> None:
    app.dependency_overrides[get_db] = _fake_db_dependency(db)
    app.dependency_overrides[get_current_user] = (
        lambda: user if user is not None else make_authenticated_user()
    )


def _fake_db_dependency(db: FakeDB):
    async def fake_get_db():
        yield db

    return fake_get_db


@pytest.fixture(autouse=True)
def _simulated_purchases_enabled(monkeypatch):
    """TASK-036: the SIMULATED instant-buy endpoints
    (/subscription/purchase-pack, /subscription/purchase-plan) are
    production-disabled by default, so the whole suite opts them back in
    — every pre-existing purchase test then exercises its original
    behavior unchanged. The gate's own both-state tests opt OUT
    explicitly with monkeypatch, so the flag itself stays covered."""
    monkeypatch.setenv("SIMULATED_PURCHASES_ENABLED", "1")


def clear_app_overrides(app: FastAPI) -> None:
    app.dependency_overrides = {}


def make_test_client() -> TestClient:
    """TestClient over the real app with server exceptions surfaced as
    500s (matching every migrated call site's ``raise_server_exceptions=
    False``)."""
    from app.main import app

    return TestClient(app, raise_server_exceptions=False)
