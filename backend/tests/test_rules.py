"""
Tests for the rules-engine backend: rule CRUD, condition-type CRUD, and
category CRUD (Task 13).

These tests mock the database session (no live PostgreSQL required),
following the same patterns as test_auth.py / test_chart_service.py:
  - app.dependency_overrides for get_current_user / get_db on end-to-end
    TestClient checks
  - lightweight fake/mock AsyncSession objects for service-level unit tests

Rule visibility/ownership scoping (app.services.rule_service) is exercised
directly against the SQLAlchemy statements it builds — compiling the
statement with literal_binds lets us assert on the exact WHERE clause
without needing a real database connection to execute it against.
"""
from __future__ import annotations

import uuid
from datetime import datetime, timezone
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.auth import UserContext
from app.models.category import Category
from app.models.condition_type import ConditionType
from app.models.rule import Rule
from app.schemas.rule import RuleCreate, RuleUpdate
from app.services import rule_service


# ---------------------------------------------------------------------------
# Shared helpers
# ---------------------------------------------------------------------------

def _make_rule(
    *,
    rule_id: str = "rule-1",
    user_id: str = "user-1",
    is_admin_rule: bool = False,
    tier: str = "FREE",
    name: str = "Test rule",
) -> Rule:
    return Rule(
        id=rule_id,
        user_id=user_id,
        name=name,
        category_id=None,
        condition_tree={"type": "AND", "children": []},
        sentiment="positive",
        strength=5,
        summary="Some interpretation text.",
        is_admin_rule=is_admin_rule,
        tier=tier,
        created_at=datetime.now(timezone.utc),
        updated_at=datetime.now(timezone.utc),
    )


def _make_subscription(*, user_id: str = "user-1", tier: str = "FREE"):
    from app.models.subscription import Subscription

    return Subscription(
        id=f"sub-{user_id}",
        user_id=user_id,
        tier=tier,
        token_balance=0,
        free_questions_used=0,
        started_at=datetime.now(timezone.utc),
        expires_at=None,
    )


class _CapturingDB:
    """
    A minimal fake AsyncSession that records the statement(s) passed to
    execute() (so tests can inspect the compiled SQL) and returns
    pre-configured results, without requiring a real database connection.

    `list_rules` (Task 20) now issues a second query against `subscriptions`
    to resolve the caller's tier — dispatched here by inspecting the
    compiled statement's target table, so the original Rule-query behavior
    (scalars_return / scalar_one_or_none_return) is untouched for every
    other call site. `captured_stmt` is kept as an alias for the *last*
    statement (backward compatible with tests that only issue one query);
    `captured_stmts` holds every statement in call order for tests that need
    to inspect the Rule-select specifically once a second query is added.
    """

    def __init__(
        self,
        scalars_return=None,
        scalar_one_or_none_return=None,
        subscription_return=None,
    ):
        self.captured_stmt = None
        self.captured_stmts = []
        self._scalars_return = scalars_return if scalars_return is not None else []
        self._scalar_one_or_none_return = scalar_one_or_none_return
        self._subscription_return = subscription_return
        self.commit = AsyncMock()
        self.add = MagicMock()
        self.delete = AsyncMock()

    async def refresh(self, obj):
        # Emulate what a real commit+refresh against PostgreSQL would
        # populate via server_default (created_at/updated_at) — the fake
        # objects built directly in Python never went through an actual
        # INSERT, so these columns would otherwise stay None.
        now = datetime.now(timezone.utc)
        if getattr(obj, "created_at", None) is None:
            obj.created_at = now
        if hasattr(obj, "updated_at") and getattr(obj, "updated_at", None) is None:
            obj.updated_at = now

    async def execute(self, stmt):
        self.captured_stmt = stmt
        self.captured_stmts.append(stmt)
        result = MagicMock()

        if "FROM subscriptions" in str(stmt):
            result.scalar_one_or_none.return_value = self._subscription_return
            return result

        result.scalars.return_value.all.return_value = self._scalars_return
        if self._scalar_one_or_none_return is not None:
            result.scalar_one_or_none.return_value = self._scalar_one_or_none_return
        else:
            result.scalar_one_or_none.return_value = (
                self._scalars_return[0] if self._scalars_return else None
            )
        return result


def _override_user(role: str, user_id: str = "test-user-id"):
    def _override():
        return UserContext(user_id=user_id, role=role)

    return _override


def _mock_get_db_factory(db):
    async def _mock_get_db():
        yield db

    return _mock_get_db


# ---------------------------------------------------------------------------
# Rule schema validation (plan.md Task 13 acceptance criterion)
# ---------------------------------------------------------------------------

class TestRuleSchemaValidation:
    """RuleCreate validates name, sentiment, strength, condition_tree."""

    def _valid_payload(self, **overrides):
        payload = dict(
            name="Mars in 10th house",
            category_id=None,
            condition_tree={"type": "leaf", "condition": "planet_in_house"},
            sentiment="positive",
            strength=7,
            summary="Indicates career drive.",
        )
        payload.update(overrides)
        return payload

    def test_valid_payload_is_accepted(self):
        rule = RuleCreate(**self._valid_payload())
        assert rule.name == "Mars in 10th house"
        assert rule.strength == 7

    def test_empty_name_is_rejected(self):
        with pytest.raises(ValidationError):
            RuleCreate(**self._valid_payload(name=""))

    @pytest.mark.parametrize("sentiment", ["good", "bad", "", "POSITIVE"])
    def test_invalid_sentiment_is_rejected(self, sentiment):
        with pytest.raises(ValidationError):
            RuleCreate(**self._valid_payload(sentiment=sentiment))

    @pytest.mark.parametrize("sentiment", ["positive", "negative", "neutral"])
    def test_valid_sentiment_values_are_accepted(self, sentiment):
        rule = RuleCreate(**self._valid_payload(sentiment=sentiment))
        assert rule.sentiment == sentiment

    @pytest.mark.parametrize("strength", [0, -1, 11, 100])
    def test_strength_out_of_range_is_rejected(self, strength):
        with pytest.raises(ValidationError):
            RuleCreate(**self._valid_payload(strength=strength))

    @pytest.mark.parametrize("strength", [1, 5, 10])
    def test_strength_in_range_is_accepted(self, strength):
        rule = RuleCreate(**self._valid_payload(strength=strength))
        assert rule.strength == strength

    def test_condition_tree_must_be_a_json_object_not_a_list(self):
        with pytest.raises(ValidationError):
            RuleCreate(**self._valid_payload(condition_tree=["not", "an", "object"]))

    def test_condition_tree_must_be_a_json_object_not_a_scalar(self):
        with pytest.raises(ValidationError):
            RuleCreate(**self._valid_payload(condition_tree="not-an-object"))

    def test_rule_update_allows_partial_fields(self):
        update = RuleUpdate(strength=9)
        dumped = update.model_dump(exclude_unset=True)
        assert dumped == {"strength": 9}


# ---------------------------------------------------------------------------
# rule_service.create_rule
# ---------------------------------------------------------------------------

class TestCreateRule:
    @pytest.mark.asyncio
    async def test_create_rule_sets_is_admin_rule_true_for_admin(self):
        db = _CapturingDB()
        user = UserContext(user_id="admin-1", role="ADMIN")
        data = RuleCreate(
            name="Admin rule",
            condition_tree={"type": "leaf"},
            sentiment="positive",
            strength=8,
            summary="summary text",
        )

        rule = await rule_service.create_rule(db, user, data)

        assert rule.is_admin_rule is True
        assert rule.user_id == "admin-1"
        db.commit.assert_awaited_once()

    @pytest.mark.asyncio
    async def test_create_rule_sets_is_admin_rule_false_for_user(self):
        db = _CapturingDB()
        user = UserContext(user_id="user-1", role="USER")
        data = RuleCreate(
            name="User rule",
            condition_tree={"type": "leaf"},
            sentiment="negative",
            strength=3,
            summary="summary text",
        )

        rule = await rule_service.create_rule(db, user, data)

        assert rule.is_admin_rule is False
        assert rule.user_id == "user-1"


# ---------------------------------------------------------------------------
# rule_service.list_rules — visibility scoping
# ---------------------------------------------------------------------------

class TestListRulesScoping:
    """
    GET /rules for a User returns own rules + all admin rules; for an Admin
    returns all rules (plan.md Task 13 acceptance criterion).
    """

    @pytest.mark.asyncio
    async def test_non_admin_query_filters_by_own_user_id_or_admin_rule(self):
        db = _CapturingDB(scalars_return=[])
        user = UserContext(user_id="user-1", role="USER")

        await rule_service.list_rules(db, user)

        # captured_stmts[0] is the Rule select; a second query (against
        # `subscriptions`, Task 20's tier lookup) is issued after it.
        compiled = str(
            db.captured_stmts[0].compile(compile_kwargs={"literal_binds": True})
        )
        assert "WHERE" in compiled
        assert "user-1" in compiled
        assert '"isAdminRule"' in compiled

    @pytest.mark.asyncio
    async def test_admin_query_has_no_visibility_filter(self):
        db = _CapturingDB(scalars_return=[])
        user = UserContext(user_id="admin-1", role="ADMIN")

        await rule_service.list_rules(db, user)

        compiled = str(
            db.captured_stmts[0].compile(compile_kwargs={"literal_binds": True})
        )
        assert "WHERE" not in compiled

    @pytest.mark.asyncio
    async def test_non_admin_receives_own_and_admin_rules_only(self):
        """
        End-to-end sanity check with a fake DB that actually applies the
        filter a real PostgreSQL server would: given a mixed set of rules,
        list_rules for a non-admin returns only their own + admin rules,
        never another user's private rule.
        """
        own_rule = _make_rule(rule_id="r1", user_id="user-1", is_admin_rule=False)
        admin_rule = _make_rule(rule_id="r2", user_id="admin-9", is_admin_rule=True)
        other_users_rule = _make_rule(rule_id="r3", user_id="user-2", is_admin_rule=False)

        class _FilteringDB(_CapturingDB):
            async def execute(self, stmt):
                self.captured_stmt = stmt
                # Emulate the WHERE clause list_rules built: own rules + admin rules.
                visible = [
                    r
                    for r in [own_rule, admin_rule, other_users_rule]
                    if r.user_id == "user-1" or r.is_admin_rule
                ]
                result = MagicMock()
                result.scalars.return_value.all.return_value = visible
                return result

        db = _FilteringDB()
        user = UserContext(user_id="user-1", role="USER")

        rules = await rule_service.list_rules(db, user)
        rule_ids = {r.id for r in rules}

        assert rule_ids == {"r1", "r2"}
        assert "r3" not in rule_ids


# ---------------------------------------------------------------------------
# rule_service.list_rules — subscription tier gating (Task 20)
# ---------------------------------------------------------------------------

class TestListRulesTierFiltering:
    """
    GET /rules excludes premium (tier=PREMIUM) admin rules unless the
    caller's own subscription tier is PREMIUM (plan.md Task 20 acceptance
    criterion). A caller with no Subscription row yet is treated as FREE.
    """

    @pytest.mark.asyncio
    async def test_free_tier_user_does_not_see_premium_admin_rule(self):
        free_admin_rule = _make_rule(rule_id="r1", user_id="admin-1", is_admin_rule=True, tier="FREE")
        premium_admin_rule = _make_rule(rule_id="r2", user_id="admin-1", is_admin_rule=True, tier="PREMIUM")
        db = _CapturingDB(
            scalars_return=[free_admin_rule, premium_admin_rule],
            subscription_return=_make_subscription(user_id="user-1", tier="FREE"),
        )
        user = UserContext(user_id="user-1", role="USER")

        rules = await rule_service.list_rules(db, user)

        assert {r.id for r in rules} == {"r1"}

    @pytest.mark.asyncio
    async def test_premium_tier_user_sees_premium_admin_rule(self):
        free_admin_rule = _make_rule(rule_id="r1", user_id="admin-1", is_admin_rule=True, tier="FREE")
        premium_admin_rule = _make_rule(rule_id="r2", user_id="admin-1", is_admin_rule=True, tier="PREMIUM")
        db = _CapturingDB(
            scalars_return=[free_admin_rule, premium_admin_rule],
            subscription_return=_make_subscription(user_id="user-1", tier="PREMIUM"),
        )
        user = UserContext(user_id="user-1", role="USER")

        rules = await rule_service.list_rules(db, user)

        assert {r.id for r in rules} == {"r1", "r2"}

    @pytest.mark.asyncio
    async def test_user_with_no_subscription_row_is_treated_as_free(self):
        premium_admin_rule = _make_rule(rule_id="r2", user_id="admin-1", is_admin_rule=True, tier="PREMIUM")
        db = _CapturingDB(scalars_return=[premium_admin_rule], subscription_return=None)
        user = UserContext(user_id="user-1", role="USER")

        rules = await rule_service.list_rules(db, user)

        assert rules == []

    @pytest.mark.asyncio
    async def test_own_premium_tier_rule_never_filtered_for_free_user(self):
        """
        The PREMIUM-tier gate only applies to *admin* rules (per plan.md's
        wording — "premium admin rules"); a non-admin user's own rule is
        never filtered by this check even if its tier happens to be
        PREMIUM (there is currently no write path setting a user rule's
        tier, but list_rules's filter is scoped to is_admin_rule regardless).
        """
        own_rule = _make_rule(rule_id="r1", user_id="user-1", is_admin_rule=False, tier="PREMIUM")
        db = _CapturingDB(
            scalars_return=[own_rule],
            subscription_return=_make_subscription(user_id="user-1", tier="FREE"),
        )
        user = UserContext(user_id="user-1", role="USER")

        rules = await rule_service.list_rules(db, user)

        assert {r.id for r in rules} == {"r1"}


# ---------------------------------------------------------------------------
# rule_service.get_rule_for_user
# ---------------------------------------------------------------------------

class TestGetRuleForUser:
    @pytest.mark.asyncio
    async def test_owner_can_fetch_own_rule(self):
        rule = _make_rule(user_id="user-1", is_admin_rule=False)
        db = _CapturingDB(scalar_one_or_none_return=rule)
        user = UserContext(user_id="user-1", role="USER")

        result = await rule_service.get_rule_for_user(db, user, rule.id)
        assert result is rule

    @pytest.mark.asyncio
    async def test_non_owner_gets_403_for_private_rule(self):
        """
        Fix iteration 1 (review finding #2): GET now returns 403 for an
        existing-but-invisible rule, matching PATCH/DELETE's 403 for the
        identical scenario, instead of 404 — see rule_service's module
        docstring "Existence-leak design decision" note.
        """
        rule = _make_rule(user_id="user-1", is_admin_rule=False)
        db = _CapturingDB(scalar_one_or_none_return=rule)
        user = UserContext(user_id="user-2", role="USER")

        with pytest.raises(HTTPException) as exc_info:
            await rule_service.get_rule_for_user(db, user, rule.id)
        assert exc_info.value.status_code == 403

    @pytest.mark.asyncio
    async def test_missing_rule_raises_404(self):
        db = _CapturingDB(scalar_one_or_none_return=None)
        user = UserContext(user_id="user-1", role="USER")

        with pytest.raises(HTTPException) as exc_info:
            await rule_service.get_rule_for_user(db, user, "missing-id")
        assert exc_info.value.status_code == 404


# ---------------------------------------------------------------------------
# rule_service.update_rule / delete_rule — ownership permission logic
# ---------------------------------------------------------------------------

class TestModifyPermissions:
    """
    PATCH/DELETE /rules/{id} return 403 if the user is not the rule owner
    (user rules) or not Admin (admin rules) — plan.md Task 13 acceptance
    criterion.
    """

    @pytest.mark.asyncio
    async def test_owner_can_update_own_user_rule(self):
        rule = _make_rule(user_id="user-1", is_admin_rule=False)
        db = _CapturingDB(scalar_one_or_none_return=rule)
        user = UserContext(user_id="user-1", role="USER")

        updated = await rule_service.update_rule(
            db, user, rule.id, RuleUpdate(strength=9)
        )
        assert updated.strength == 9

    @pytest.mark.asyncio
    async def test_non_owner_user_gets_403_updating_user_rule(self):
        rule = _make_rule(user_id="user-1", is_admin_rule=False)
        db = _CapturingDB(scalar_one_or_none_return=rule)
        other_user = UserContext(user_id="user-2", role="USER")

        with pytest.raises(HTTPException) as exc_info:
            await rule_service.update_rule(
                db, other_user, rule.id, RuleUpdate(strength=9)
            )
        assert exc_info.value.status_code == 403

    @pytest.mark.asyncio
    async def test_admin_gets_403_updating_someone_elses_user_rule(self):
        """Admins do not get blanket edit rights over private user rules —
        requirements.md #25: user rules are 'private to their creator'."""
        rule = _make_rule(user_id="user-1", is_admin_rule=False)
        db = _CapturingDB(scalar_one_or_none_return=rule)
        admin = UserContext(user_id="admin-1", role="ADMIN")

        with pytest.raises(HTTPException) as exc_info:
            await rule_service.update_rule(db, admin, rule.id, RuleUpdate(strength=9))
        assert exc_info.value.status_code == 403

    @pytest.mark.asyncio
    async def test_non_admin_gets_403_updating_admin_rule(self):
        rule = _make_rule(user_id="admin-1", is_admin_rule=True)
        db = _CapturingDB(scalar_one_or_none_return=rule)
        user = UserContext(user_id="user-1", role="USER")

        with pytest.raises(HTTPException) as exc_info:
            await rule_service.update_rule(db, user, rule.id, RuleUpdate(strength=9))
        assert exc_info.value.status_code == 403

    @pytest.mark.asyncio
    async def test_any_admin_can_update_admin_rule(self):
        rule = _make_rule(user_id="admin-1", is_admin_rule=True)
        db = _CapturingDB(scalar_one_or_none_return=rule)
        other_admin = UserContext(user_id="admin-2", role="ADMIN")

        updated = await rule_service.update_rule(
            db, other_admin, rule.id, RuleUpdate(strength=9)
        )
        assert updated.strength == 9

    @pytest.mark.asyncio
    async def test_non_owner_gets_403_deleting_user_rule(self):
        rule = _make_rule(user_id="user-1", is_admin_rule=False)
        db = _CapturingDB(scalar_one_or_none_return=rule)
        other_user = UserContext(user_id="user-2", role="USER")

        with pytest.raises(HTTPException) as exc_info:
            await rule_service.delete_rule(db, other_user, rule.id)
        assert exc_info.value.status_code == 403
        db.delete.assert_not_awaited()

    @pytest.mark.asyncio
    async def test_owner_can_delete_own_user_rule(self):
        rule = _make_rule(user_id="user-1", is_admin_rule=False)
        db = _CapturingDB(scalar_one_or_none_return=rule)
        user = UserContext(user_id="user-1", role="USER")

        await rule_service.delete_rule(db, user, rule.id)
        db.delete.assert_awaited_once_with(rule)

    @pytest.mark.asyncio
    async def test_update_missing_rule_raises_404(self):
        db = _CapturingDB(scalar_one_or_none_return=None)
        user = UserContext(user_id="user-1", role="USER")

        with pytest.raises(HTTPException) as exc_info:
            await rule_service.update_rule(db, user, "missing-id", RuleUpdate(strength=9))
        assert exc_info.value.status_code == 404


# ---------------------------------------------------------------------------
# End-to-end: /rules, /condition-types, /categories via TestClient
# ---------------------------------------------------------------------------

class TestRulesEndpointAuth:
    def _client(self):
        from app.main import app

        return TestClient(app, raise_server_exceptions=False)

    def test_post_rules_returns_401_with_no_authorization_header(self):
        client = self._client()
        response = client.post(
            "/rules",
            json={
                "name": "x",
                "condition_tree": {"type": "leaf"},
                "sentiment": "positive",
                "strength": 5,
                "summary": "s",
            },
        )
        assert response.status_code == 401

    def test_get_rules_returns_401_with_no_authorization_header(self):
        client = self._client()
        response = client.get("/rules")
        assert response.status_code == 401


class TestRuleDetailEndpoints:
    """
    Full TestClient round-trips for GET/PATCH/DELETE /rules/{id} (fix
    iteration 1, review finding #1). These exercise FastAPI's routing,
    dependency ordering, path-param binding, and response serialization —
    not just the underlying rule_service functions, which were already
    unit-tested directly above (TestGetRuleForUser / TestModifyPermissions).
    """

    def _override(self, db, role: str, user_id: str = "test-user-id"):
        from app.auth import get_current_user
        from app.database import get_db
        from app.main import app

        app.dependency_overrides[get_current_user] = _override_user(
            role, user_id=user_id
        )
        app.dependency_overrides[get_db] = _mock_get_db_factory(db)
        return app

    def _clear(self):
        from app.main import app

        app.dependency_overrides = {}

    # -- GET /rules/{id} ---------------------------------------------------

    def test_get_rule_by_id_returns_200_for_owner(self):
        rule = _make_rule(rule_id="rule-1", user_id="user-1", is_admin_rule=False)
        db = _CapturingDB(scalar_one_or_none_return=rule)
        app = self._override(db, "USER", user_id="user-1")
        try:
            response = TestClient(app, raise_server_exceptions=False).get(
                "/rules/rule-1"
            )
        finally:
            self._clear()

        assert response.status_code == 200
        body = response.json()
        assert body["id"] == "rule-1"
        assert body["user_id"] == "user-1"

    def test_get_rule_by_id_returns_403_for_non_owner_on_user_rule(self):
        rule = _make_rule(rule_id="rule-1", user_id="user-1", is_admin_rule=False)
        db = _CapturingDB(scalar_one_or_none_return=rule)
        app = self._override(db, "USER", user_id="user-2")
        try:
            response = TestClient(app, raise_server_exceptions=False).get(
                "/rules/rule-1"
            )
        finally:
            self._clear()

        assert response.status_code == 403

    def test_get_rule_by_id_returns_200_for_admin_on_any_rule(self):
        rule = _make_rule(rule_id="rule-1", user_id="user-1", is_admin_rule=False)
        db = _CapturingDB(scalar_one_or_none_return=rule)
        app = self._override(db, "ADMIN", user_id="admin-1")
        try:
            response = TestClient(app, raise_server_exceptions=False).get(
                "/rules/rule-1"
            )
        finally:
            self._clear()

        assert response.status_code == 200

    def test_get_rule_by_id_returns_404_when_missing(self):
        db = _CapturingDB(scalar_one_or_none_return=None)
        app = self._override(db, "USER", user_id="user-1")
        try:
            response = TestClient(app, raise_server_exceptions=False).get(
                "/rules/missing-id"
            )
        finally:
            self._clear()

        assert response.status_code == 404

    def test_get_rule_by_id_returns_401_with_no_authorization_header(self):
        from app.main import app

        response = TestClient(app, raise_server_exceptions=False).get(
            "/rules/rule-1"
        )
        assert response.status_code == 401

    # -- PATCH /rules/{id} ---------------------------------------------------

    def test_patch_rule_returns_200_for_owner(self):
        rule = _make_rule(rule_id="rule-1", user_id="user-1", is_admin_rule=False)
        db = _CapturingDB(scalar_one_or_none_return=rule)
        app = self._override(db, "USER", user_id="user-1")
        try:
            response = TestClient(app, raise_server_exceptions=False).patch(
                "/rules/rule-1", json={"strength": 9}
            )
        finally:
            self._clear()

        assert response.status_code == 200
        assert response.json()["strength"] == 9

    def test_patch_rule_returns_403_for_non_owner_on_user_rule(self):
        rule = _make_rule(rule_id="rule-1", user_id="user-1", is_admin_rule=False)
        db = _CapturingDB(scalar_one_or_none_return=rule)
        app = self._override(db, "USER", user_id="user-2")
        try:
            response = TestClient(app, raise_server_exceptions=False).patch(
                "/rules/rule-1", json={"strength": 9}
            )
        finally:
            self._clear()

        assert response.status_code == 403

    def test_patch_rule_returns_403_for_non_admin_on_admin_rule(self):
        rule = _make_rule(rule_id="rule-1", user_id="admin-1", is_admin_rule=True)
        db = _CapturingDB(scalar_one_or_none_return=rule)
        app = self._override(db, "USER", user_id="user-1")
        try:
            response = TestClient(app, raise_server_exceptions=False).patch(
                "/rules/rule-1", json={"strength": 9}
            )
        finally:
            self._clear()

        assert response.status_code == 403

    def test_patch_rule_returns_200_for_admin_on_admin_rule(self):
        rule = _make_rule(rule_id="rule-1", user_id="admin-1", is_admin_rule=True)
        db = _CapturingDB(scalar_one_or_none_return=rule)
        app = self._override(db, "ADMIN", user_id="admin-2")
        try:
            response = TestClient(app, raise_server_exceptions=False).patch(
                "/rules/rule-1", json={"strength": 9}
            )
        finally:
            self._clear()

        assert response.status_code == 200

    def test_patch_rule_returns_404_when_missing(self):
        db = _CapturingDB(scalar_one_or_none_return=None)
        app = self._override(db, "USER", user_id="user-1")
        try:
            response = TestClient(app, raise_server_exceptions=False).patch(
                "/rules/missing-id", json={"strength": 9}
            )
        finally:
            self._clear()

        assert response.status_code == 404

    def test_patch_rule_returns_401_with_no_authorization_header(self):
        from app.main import app

        response = TestClient(app, raise_server_exceptions=False).patch(
            "/rules/rule-1", json={"strength": 9}
        )
        assert response.status_code == 401

    # -- DELETE /rules/{id} ---------------------------------------------------

    def test_delete_rule_returns_204_for_owner(self):
        rule = _make_rule(rule_id="rule-1", user_id="user-1", is_admin_rule=False)
        db = _CapturingDB(scalar_one_or_none_return=rule)
        app = self._override(db, "USER", user_id="user-1")
        try:
            response = TestClient(app, raise_server_exceptions=False).delete(
                "/rules/rule-1"
            )
        finally:
            self._clear()

        assert response.status_code == 204
        db.delete.assert_awaited_once_with(rule)

    def test_delete_rule_returns_403_for_non_owner_on_user_rule(self):
        rule = _make_rule(rule_id="rule-1", user_id="user-1", is_admin_rule=False)
        db = _CapturingDB(scalar_one_or_none_return=rule)
        app = self._override(db, "USER", user_id="user-2")
        try:
            response = TestClient(app, raise_server_exceptions=False).delete(
                "/rules/rule-1"
            )
        finally:
            self._clear()

        assert response.status_code == 403
        db.delete.assert_not_awaited()

    def test_delete_rule_returns_403_for_non_admin_on_admin_rule(self):
        rule = _make_rule(rule_id="rule-1", user_id="admin-1", is_admin_rule=True)
        db = _CapturingDB(scalar_one_or_none_return=rule)
        app = self._override(db, "USER", user_id="user-1")
        try:
            response = TestClient(app, raise_server_exceptions=False).delete(
                "/rules/rule-1"
            )
        finally:
            self._clear()

        assert response.status_code == 403
        db.delete.assert_not_awaited()

    def test_delete_rule_returns_204_for_admin_on_admin_rule(self):
        rule = _make_rule(rule_id="rule-1", user_id="admin-1", is_admin_rule=True)
        db = _CapturingDB(scalar_one_or_none_return=rule)
        app = self._override(db, "ADMIN", user_id="admin-2")
        try:
            response = TestClient(app, raise_server_exceptions=False).delete(
                "/rules/rule-1"
            )
        finally:
            self._clear()

        assert response.status_code == 204
        db.delete.assert_awaited_once_with(rule)

    def test_delete_rule_returns_404_when_missing(self):
        db = _CapturingDB(scalar_one_or_none_return=None)
        app = self._override(db, "USER", user_id="user-1")
        try:
            response = TestClient(app, raise_server_exceptions=False).delete(
                "/rules/missing-id"
            )
        finally:
            self._clear()

        assert response.status_code == 404

    def test_delete_rule_returns_401_with_no_authorization_header(self):
        from app.main import app

        response = TestClient(app, raise_server_exceptions=False).delete(
            "/rules/rule-1"
        )
        assert response.status_code == 401


class TestConditionTypesEndpoint:
    def test_post_condition_types_returns_403_for_user_role(self):
        from app.auth import get_current_user
        from app.database import get_db
        from app.main import app

        db = _CapturingDB()
        app.dependency_overrides[get_current_user] = _override_user("USER")
        app.dependency_overrides[get_db] = _mock_get_db_factory(db)

        try:
            client = TestClient(app, raise_server_exceptions=False)
            response = client.post(
                "/condition-types",
                json={
                    "name": "Planet in house",
                    "slug": "planet-in-house",
                    "param_schema": {"planet": "string", "house": "int"},
                },
            )
        finally:
            app.dependency_overrides = {}

        assert response.status_code == 403

    def test_post_condition_types_returns_201_for_admin_role(self):
        from app.auth import get_current_user
        from app.database import get_db
        from app.main import app

        db = _CapturingDB()
        app.dependency_overrides[get_current_user] = _override_user(
            "ADMIN", user_id="admin-1"
        )
        app.dependency_overrides[get_db] = _mock_get_db_factory(db)

        try:
            client = TestClient(app, raise_server_exceptions=False)
            response = client.post(
                "/condition-types",
                json={
                    "name": "Planet in house",
                    "slug": "planet-in-house",
                    "param_schema": {"planet": "string", "house": "int"},
                },
            )
        finally:
            app.dependency_overrides = {}

        assert response.status_code == 201
        body = response.json()
        assert body["name"] == "Planet in house"
        assert body["slug"] == "planet-in-house"
        assert body["created_by"] == "admin-1"

    def test_get_condition_types_sorted_by_name(self):
        from app.auth import get_current_user
        from app.database import get_db
        from app.main import app

        db = _CapturingDB(scalars_return=[])
        app.dependency_overrides[get_current_user] = _override_user("USER")
        app.dependency_overrides[get_db] = _mock_get_db_factory(db)

        try:
            client = TestClient(app, raise_server_exceptions=False)
            response = client.get("/condition-types")
        finally:
            app.dependency_overrides = {}

        assert response.status_code == 200
        compiled = str(db.captured_stmt.compile(compile_kwargs={"literal_binds": True}))
        assert "ORDER BY condition_types.name" in compiled

    def test_post_condition_types_returns_401_with_no_authorization_header(self):
        from app.main import app

        client = TestClient(app, raise_server_exceptions=False)
        response = client.post(
            "/condition-types",
            json={"name": "x", "slug": "x", "param_schema": {}},
        )
        assert response.status_code == 401


class TestCategoriesEndpoint:
    def test_post_categories_returns_403_for_user_role(self):
        from app.auth import get_current_user
        from app.database import get_db
        from app.main import app

        db = _CapturingDB()
        app.dependency_overrides[get_current_user] = _override_user("USER")
        app.dependency_overrides[get_db] = _mock_get_db_factory(db)

        try:
            client = TestClient(app, raise_server_exceptions=False)
            response = client.post(
                "/categories", json={"name": "Career", "slug": "career"}
            )
        finally:
            app.dependency_overrides = {}

        assert response.status_code == 403

    def test_post_categories_returns_201_for_admin_role(self):
        from app.auth import get_current_user
        from app.database import get_db
        from app.main import app

        db = _CapturingDB()
        app.dependency_overrides[get_current_user] = _override_user(
            "ADMIN", user_id="admin-1"
        )
        app.dependency_overrides[get_db] = _mock_get_db_factory(db)

        try:
            client = TestClient(app, raise_server_exceptions=False)
            response = client.post(
                "/categories", json={"name": "Career", "slug": "career"}
            )
        finally:
            app.dependency_overrides = {}

        assert response.status_code == 201
        body = response.json()
        assert body["name"] == "Career"
        assert body["slug"] == "career"

    def test_get_categories_returns_all_categories(self):
        from app.auth import get_current_user
        from app.database import get_db
        from app.main import app

        categories = [
            Category(id="c1", name="Career", slug="career", created_at=datetime.now(timezone.utc)),
            Category(id="c2", name="Marriage", slug="marriage", created_at=datetime.now(timezone.utc)),
        ]
        db = _CapturingDB(scalars_return=categories)
        app.dependency_overrides[get_current_user] = _override_user("USER")
        app.dependency_overrides[get_db] = _mock_get_db_factory(db)

        try:
            client = TestClient(app, raise_server_exceptions=False)
            response = client.get("/categories")
        finally:
            app.dependency_overrides = {}

        assert response.status_code == 200
        body = response.json()
        assert {c["slug"] for c in body} == {"career", "marriage"}


# ---------------------------------------------------------------------------
# condition_tree redaction on GET /rules and GET /rules/{id} (Task 38)
# ---------------------------------------------------------------------------
#
# requirements.md #19a: admin rules' condition trees are never exposed to
# end users. Task 14's POST /evaluate redacted via EvaluatedRuleResponse /
# _serialize_rule; Task 38 applies the same pattern to GET /rules and
# GET /rules/{id} via RuleRedactedResponse / routers.rules._redact.

class TestRuleConditionTreeRedaction:
    def _override(self, db, role: str, user_id: str):
        from app.auth import get_current_user
        from app.database import get_db
        from app.main import app

        app.dependency_overrides[get_current_user] = _override_user(
            role, user_id=user_id
        )
        app.dependency_overrides[get_db] = _mock_get_db_factory(db)
        return app

    def _clear(self):
        from app.main import app

        app.dependency_overrides = {}

    def test_get_rules_redacts_admin_rule_tree_for_non_admin(self):
        admin_rule = _make_rule(rule_id="admin-rule", user_id="admin-1", is_admin_rule=True)
        own_rule = _make_rule(rule_id="own-rule", user_id="user-1", is_admin_rule=False)
        db = _CapturingDB(scalars_return=[admin_rule, own_rule])
        app = self._override(db, "USER", user_id="user-1")
        try:
            response = TestClient(app, raise_server_exceptions=False).get("/rules")
        finally:
            self._clear()

        assert response.status_code == 200
        body = {r["id"]: r for r in response.json()}
        assert body["admin-rule"]["condition_tree"] is None
        assert body["own-rule"]["condition_tree"] == {"type": "AND", "children": []}

    def test_get_rules_keeps_admin_rule_tree_for_admin_caller(self):
        admin_rule = _make_rule(rule_id="admin-rule", user_id="admin-1", is_admin_rule=True)
        db = _CapturingDB(scalars_return=[admin_rule])
        app = self._override(db, "ADMIN", user_id="admin-1")
        try:
            response = TestClient(app, raise_server_exceptions=False).get("/rules")
        finally:
            self._clear()

        assert response.status_code == 200
        assert response.json()[0]["condition_tree"] == {"type": "AND", "children": []}

    def test_get_rule_by_id_redacts_admin_rule_tree_for_non_admin(self):
        admin_rule = _make_rule(rule_id="admin-rule", user_id="admin-1", is_admin_rule=True)
        db = _CapturingDB(scalar_one_or_none_return=admin_rule)
        app = self._override(db, "USER", user_id="user-1")
        try:
            response = TestClient(app, raise_server_exceptions=False).get("/rules/admin-rule")
        finally:
            self._clear()

        assert response.status_code == 200
        body = response.json()
        assert body["is_admin_rule"] is True
        assert body["condition_tree"] is None

    def test_get_rule_by_id_keeps_admin_rule_tree_for_admin_caller(self):
        admin_rule = _make_rule(rule_id="admin-rule", user_id="admin-1", is_admin_rule=True)
        db = _CapturingDB(scalar_one_or_none_return=admin_rule)
        app = self._override(db, "ADMIN", user_id="admin-1")
        try:
            response = TestClient(app, raise_server_exceptions=False).get("/rules/admin-rule")
        finally:
            self._clear()

        assert response.status_code == 200
        assert response.json()["condition_tree"] == {"type": "AND", "children": []}

    def test_get_rule_by_id_keeps_tree_for_non_admin_own_user_rule(self):
        own_rule = _make_rule(rule_id="own-rule", user_id="user-1", is_admin_rule=False)
        db = _CapturingDB(scalar_one_or_none_return=own_rule)
        app = self._override(db, "USER", user_id="user-1")
        try:
            response = TestClient(app, raise_server_exceptions=False).get("/rules/own-rule")
        finally:
            self._clear()

        assert response.status_code == 200
        assert response.json()["condition_tree"] == {"type": "AND", "children": []}
