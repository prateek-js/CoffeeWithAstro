"""
Tests for chart-endpoint ownership enforcement (Task 38).

Gap closed: GET /chart/{kundli_id} and GET /divisional/{kundli_id}/{chart}
previously checked kundli existence but not ownership, so any authenticated
user could read another user's charts. They now follow the same
404-before-403 convention as the other ownership-checked routers
(prediction.py, ai_chat.py):
  - 404 for a genuinely nonexistent kundli
  - 403 when the kundli exists but belongs to a different user

DB/auth mocking follows the test_chart_service.py pattern:
app.dependency_overrides for get_current_user / get_db on TestClient
checks, with a lightweight fake AsyncSession returning pre-configured
results per query.
"""
from __future__ import annotations

from unittest.mock import AsyncMock, MagicMock, patch

from app.auth import UserContext

from fastapi.testclient import TestClient


def _make_kundli(user_id: str, kundli_id: str = "kundli-b"):
    kundli = MagicMock()
    kundli.id = kundli_id
    kundli.user_id = user_id
    return kundli


class _FakeResult:
    def __init__(self, value):
        self._value = value

    def scalar_one_or_none(self):
        return self._value


class _FakeDB:
    """Fake AsyncSession returning a scripted sequence of query results."""

    def __init__(self, *results):
        self._results = list(results)

    async def execute(self, stmt):
        return _FakeDB._Result(self._results.pop(0))

    class _Result:
        def __init__(self, value):
            self._value = value

        def scalar_one_or_none(self):
            return self._value


def _override(user_id: str, db):
    from app.auth import get_current_user
    from app.database import get_db
    from app.main import app


    # Real UserContext (not a bare type stub): routers read user.is_admin
    # (added by ba87ac6), which only exists as a property on the real model.
    app.dependency_overrides[get_current_user] = lambda: UserContext(
        user_id=user_id, role="USER"
    )
    app.dependency_overrides[get_db] = _fake_get_db_factory(db)


def _fake_get_db_factory(db):
    async def _fake_get_db():
        yield db

    return _fake_get_db


def _clear():
    from app.main import app

    app.dependency_overrides = {}


class TestChartOwnership:
    """Cross-user attempts: User A's token against User B's kundli."""

    def test_get_chart_returns_403_for_non_owner(self):
        from app.main import app

        db = _FakeDB(_make_kundli(user_id="user-b", kundli_id="kundli-b"))
        _override("user-a", db)
        try:
            client = TestClient(app, raise_server_exceptions=False)
            response = client.get("/chart/kundli-b")
        finally:
            _clear()

        assert response.status_code == 403
        assert "does not belong" in response.json()["detail"]

    def test_get_divisional_returns_403_for_non_owner(self):
        from app.main import app

        db = _FakeDB(_make_kundli(user_id="user-b", kundli_id="kundli-b"))
        _override("user-a", db)
        try:
            client = TestClient(app, raise_server_exceptions=False)
            response = client.get("/divisional/kundli-b/D9")
        finally:
            _clear()

        assert response.status_code == 403
        assert "does not belong" in response.json()["detail"]

    def test_get_chart_returns_404_for_nonexistent_kundli(self):
        from app.main import app

        db = _FakeDB(None)
        _override("user-a", db)
        try:
            client = TestClient(app, raise_server_exceptions=False)
            response = client.get("/chart/no-such-kundli")
        finally:
            _clear()

        assert response.status_code == 404

    def test_get_divisional_returns_404_for_nonexistent_kundli(self):
        from app.main import app

        db = _FakeDB(None)
        _override("user-a", db)
        try:
            client = TestClient(app, raise_server_exceptions=False)
            response = client.get("/divisional/no-such-kundli/D9")
        finally:
            _clear()

        assert response.status_code == 404


class TestPostChartOwnership:
    """
    POST /chart ownership enforcement (BOLA residual closed after Task 38).
    Mirrors the GET conventions: 404-before-403, same detail message.
    """

    def test_post_chart_returns_403_for_non_owner(self):
        from app.main import app

        db = _FakeDB(_make_kundli(user_id="user-b", kundli_id="kundli-b"))
        _override("user-a", db)
        try:
            client = TestClient(app, raise_server_exceptions=False)
            response = client.post(
                "/chart",
                json={"kundli_id": "kundli-b", "house_system": "P"},
            )
        finally:
            _clear()

        assert response.status_code == 403
        assert (
            response.json()["detail"]
            == "Kundli kundli-b does not belong to the requesting user"
        )

    def test_post_chart_returns_404_for_nonexistent_kundli(self):
        from app.main import app

        db = _FakeDB(None)
        _override("user-a", db)
        try:
            client = TestClient(app, raise_server_exceptions=False)
            response = client.post(
                "/chart",
                json={"kundli_id": "no-such-kundli", "house_system": "P"},
            )
        finally:
            _clear()

        assert response.status_code == 404
        assert "Kundli not found" in response.json()["detail"]

    def test_post_chart_succeeds_for_owner(self):
        from unittest.mock import patch

        from app.main import app
        from app.services.payload_crypto import decrypt_payload

        db = _FakeDB(_make_kundli(user_id="user-a", kundli_id="kundli-a"))
        _override("user-a", db)
        mock_generate_chart = AsyncMock(
            return_value={
                "kundli_id": "kundli-a",
                "house_system": "P",
                "planets": [],
                "house_cusps": {},
                "divisional_charts": {},
                "dashas": {},
                "kp_cusps": [],
                "kp_planet_sublords": [],
                "kp_significators": {},
                "chalit": [],
            }
        )
        try:
            client = TestClient(app, raise_server_exceptions=False)
            with patch(
                "app.routers.chart.generate_chart", new=mock_generate_chart
            ):
                response = client.post(
                    "/chart",
                    json={"kundli_id": "kundli-a", "house_system": "P"},
                )
        finally:
            _clear()

        assert response.status_code == 200
        decrypted = decrypt_payload(response.content, aad=b"kundli-a")
        assert decrypted["kundli_id"] == "kundli-a"
        # The owner path must actually reach generate_chart — a gate mutated
        # to reject everyone would fail this assertion.
        mock_generate_chart.assert_awaited_once()


class TestEvaluateOwnership:
    """
    POST /evaluate ownership enforcement (BOLA residual closed in fix
    iteration 2 — same class as POST /chart). Mirrors the GET/POST chart
    conventions: 404-before-403, same detail messages, check before
    generate_chart and before any rule evaluation.
    """

    def test_evaluate_returns_403_for_non_owner(self):
        from app.main import app

        db = _FakeDB(_make_kundli(user_id="user-b", kundli_id="kundli-b"))
        _override("user-a", db)
        try:
            client = TestClient(app, raise_server_exceptions=False)
            response = client.post(
                "/evaluate",
                json={"kundli_id": "kundli-b", "house_system": "P"},
            )
        finally:
            _clear()

        assert response.status_code == 403
        assert (
            response.json()["detail"]
            == "Kundli kundli-b does not belong to the requesting user"
        )

    def test_evaluate_returns_404_for_nonexistent_kundli(self):
        from app.main import app

        db = _FakeDB(None)
        _override("user-a", db)
        try:
            client = TestClient(app, raise_server_exceptions=False)
            response = client.post(
                "/evaluate",
                json={"kundli_id": "no-such-kundli", "house_system": "P"},
            )
        finally:
            _clear()

        assert response.status_code == 404
        assert "Kundli not found" in response.json()["detail"]

    def test_evaluate_succeeds_for_owner(self):
        from app.main import app

        chart_payload = {
            "kundli_id": "kundli-a",
            "house_system": "P",
            "planets": [],
            "house_cusps": {},
            "divisional_charts": {},
            "dashas": {},
            "kp_cusps": [],
            "kp_planet_sublords": [],
            "kp_significators": {},
            "chalit": [],
        }
        db = _FakeDB(_make_kundli(user_id="user-a", kundli_id="kundli-a"))
        _override("user-a", db)
        mock_generate_chart = AsyncMock(return_value=chart_payload)
        try:
            client = TestClient(app, raise_server_exceptions=False)
            with patch(
                "app.routers.evaluate.generate_chart", new=mock_generate_chart
            ), patch(
                "app.routers.evaluate.evaluate_rules",
                return_value=[],
            ) as mock_evaluate_rules, patch(
                "app.routers.evaluate.rule_service.list_rules",
                new=AsyncMock(return_value=[]),
            ):
                response = client.post(
                    "/evaluate",
                    json={"kundli_id": "kundli-a", "house_system": "P"},
                )
        finally:
            _clear()

        assert response.status_code == 200
        assert response.json() == {}
        # Evaluation proceeded normally past the gate.
        mock_generate_chart.assert_awaited_once()
        mock_evaluate_rules.assert_called_once()


class TestChartOwnershipAdminRole:
    """
    ADMIN callers bypass the chart ownership gate (ba87ac6: "Allow ADMIN
    role to inspect and manage any kundli across dashboard pages and API
    routes" — the `and not user.is_admin` clause on every 403 check in
    chart.py). Task 38's original test asserted the opposite (strict
    per-owner 403 for admins too); the product decision in ba87ac6
    superseded it and this test documents the superseding behavior.

    NOTE: the original version of this test used a bare ``type("UC", ...)``
    stub without ``is_admin`` — after ba87ac6 added the ``is_admin`` read
    to the ownership check, that stub raised AttributeError and surfaced as
    a misleading 500, masking the stale assertion for weeks. The real
    ``UserContext`` (which carries the ``is_admin`` property) is used here
    so the gate is actually exercised.
    """

    def test_admin_gets_access_to_other_users_kundli(self):
        from app.auth import get_current_user
        from app.database import get_db
        from app.main import app

        # Sequence: kundli lookup, then the cache-entry lookup (GET /chart
        # proceeds past the ownership gate for admins and queries the
        # cache; None → generate_chart path, which the test stops before
        # by patching it).
        db = _FakeDB(
            _make_kundli(user_id="user-b", kundli_id="kundli-b"),
            None,
        )
        app.dependency_overrides[get_current_user] = lambda: UserContext(
            user_id="admin-1", role="ADMIN"
        )
        app.dependency_overrides[get_db] = _fake_get_db_factory(db)
        try:
            with patch(
                "app.routers.chart.generate_chart",
                new_callable=AsyncMock,
                return_value={},
            ), patch(
                "app.routers.chart.encrypt_payload",
                return_value=b"blob",
            ):
                client = TestClient(app, raise_server_exceptions=False)
                response = client.get("/chart/kundli-b")
        finally:
            _clear()

        # The ownership gate did NOT fire for the ADMIN caller — the
        # request proceeded past it (to the cache lookup / generation).
        assert response.status_code != 403
