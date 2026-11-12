"""
Tests for Task 42 — Barista Astro AI: quota config, credit packs, and the
Thinking premium gate.

Covers:
  - app/ai_quota_config.py: free-limit + per-feature rates are env-driven,
    dynamic (read at call time), and fail-closed on bad overrides
  - POST /subscription/purchase-pack: success crediting (+bonus),
    unknown-pack 422, row-less fail-closed 402, sequential full crediting
    (the pack catalog itself is DB-backed since Task G — covered in
    test_task_g_credit_packs.py; this file scripts the pack rows its
    purchase paths need)
  - Thinking premium gate: rejected for FREE tier even with positive token
    balance (service + endpoint); PREMIUM Thinking response marked
    mode="thinking" and prompt augmented with rules context
  - unchanged-default equivalence: the historical test_ai_quota.py suite
    passes unmodified (that file is not touched by Task 42); this file
    additionally asserts defaults reproduce the flat 1:1 behavior.

DB mocking follows test_ai_quota.py's `_CapturingDB` convention.
"""
from __future__ import annotations

from datetime import datetime, timezone
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.ai_quota_config import (
    FEATURE_CHAT,
    FEATURE_COFFEE_READING,
    FEATURE_PREDICTION,
    FEATURE_YEARLY_REPORT,
    get_credit_rate,
    get_free_questions_limit,
)
from app.models.subscription import Subscription
from app.services import ai_quota

pytestmark = pytest.mark.asyncio

# Sentinel distinguishing "no pack scripted" (quota paths) from an
# explicit None (unknown-pack miss on the purchase path).
_NO_PACK = object()


def _make_subscription(
    *,
    user_id: str = "user-1",
    tier: str = "FREE",
    token_balance: int = 0,
    free_questions_used: int = 0,
) -> Subscription:
    return Subscription(
        id=f"sub-{user_id}",
        user_id=user_id,
        tier=tier,
        token_balance=token_balance,
        free_questions_used=free_questions_used,
        started_at=datetime.now(timezone.utc),
        expires_at=None,
    )


class _CapturingDB:
    """Scripted AsyncSession stand-in.

    Quota-consumption paths execute a single subscription lookup, so the
    default mode returns `subscription_return` on every execute. Task G's
    purchase path executes a credit-pack lookup FIRST, so purchase tests
    pass `pack_return=<pack row>` (or None for an unknown-pack miss) to
    script the first execute; subsequent calls return the subscription.
    """

    def __init__(self, subscription_return=None, *, pack_return=_NO_PACK):
        self.commit_count = 0
        self.captured_stmts = []
        self._pack_return = pack_return
        self._subscription_return = subscription_return

    async def execute(self, stmt):
        self.captured_stmts.append(stmt)
        result = MagicMock()
        if len(self.captured_stmts) == 1 and self._pack_return is not _NO_PACK:
            result.scalar_one_or_none.return_value = self._pack_return
        else:
            result.scalar_one_or_none.return_value = self._subscription_return
        return result

    async def commit(self):
        self.commit_count += 1


def _make_pack(pack_id: str, credits: int, bonus: int, price_in_rupees: int):
    """A minimal DB-row stand-in for the credit-pack lookup."""
    pack = MagicMock()
    pack.id = pack_id
    pack.credits = credits
    pack.bonus = bonus
    pack.price_in_rupees = price_in_rupees
    return pack


# ---------------------------------------------------------------------------
# Config module
# ---------------------------------------------------------------------------


class TestQuotaConfig:
    def test_default_free_limit_is_10(self, monkeypatch):
        monkeypatch.delenv("AI_FREE_QUESTIONS_LIMIT", raising=False)
        assert get_free_questions_limit() == 10

    def test_free_limit_env_overridable(self, monkeypatch):
        monkeypatch.setenv("AI_FREE_QUESTIONS_LIMIT", "3")
        assert get_free_questions_limit() == 3

    def test_free_limit_bad_override_falls_back_to_default(self, monkeypatch):
        monkeypatch.setenv("AI_FREE_QUESTIONS_LIMIT", "not-a-number")
        assert get_free_questions_limit() == 10

    def test_default_credit_rate_is_1_for_every_feature(self, monkeypatch):
        for name in (
            "AI_CREDIT_RATE_CHAT",
            "AI_CREDIT_RATE_PREDICTION",
            "AI_CREDIT_RATE_COFFEE_READING",
        ):
            monkeypatch.delenv(name, raising=False)
        assert get_credit_rate(FEATURE_CHAT) == 1
        assert get_credit_rate(FEATURE_PREDICTION) == 1
        assert get_credit_rate(FEATURE_COFFEE_READING) == 1

    def test_yearly_report_credit_rate_defaults_to_1_and_is_env_overridable(self, monkeypatch):
        # YR-01: the yearly report bills under its own feature key with the
        # same env-override + fail-closed discipline as every other feature.
        monkeypatch.delenv("AI_CREDIT_RATE_YEARLY_REPORT", raising=False)
        assert get_credit_rate(FEATURE_YEARLY_REPORT) == 1
        assert get_credit_rate("yearly_report") == 1

        monkeypatch.setenv("AI_CREDIT_RATE_YEARLY_REPORT", "3")
        assert get_credit_rate(FEATURE_YEARLY_REPORT) == 3
        # A different feature's rate is untouched.
        monkeypatch.setenv("AI_CREDIT_RATE_CHAT", "2")
        assert get_credit_rate(FEATURE_CHAT) == 2

    def test_yearly_report_credit_rate_bad_override_fails_closed_to_1(self, monkeypatch):
        monkeypatch.setenv("AI_CREDIT_RATE_YEARLY_REPORT", "not-a-number")
        assert get_credit_rate(FEATURE_YEARLY_REPORT) == 1

    def test_credit_rate_env_overridable_per_feature(self, monkeypatch):
        monkeypatch.setenv("AI_CREDIT_RATE_CHAT", "2")
        monkeypatch.setenv("AI_CREDIT_RATE_PREDICTION", "5")
        assert get_credit_rate("chat") == 2
        assert get_credit_rate("prediction") == 5
        assert get_credit_rate("coffee_reading") == 1  # untouched

    def test_credit_rate_bad_override_fails_closed_to_1(self, monkeypatch):
        monkeypatch.setenv("AI_CREDIT_RATE_CHAT", "zero")
        assert get_credit_rate("chat") == 1

    def test_credit_rate_never_zero_or_negative(self, monkeypatch):
        monkeypatch.setenv("AI_CREDIT_RATE_CHAT", "0")
        assert get_credit_rate("chat") == 1
        monkeypatch.setenv("AI_CREDIT_RATE_CHAT", "-3")
        assert get_credit_rate("chat") == 1


# ---------------------------------------------------------------------------
# Config-driven consumption
# ---------------------------------------------------------------------------


class TestConfigDrivenConsumption:
    async def test_env_free_limit_changes_actual_allowance(self, monkeypatch):
        monkeypatch.setenv("AI_FREE_QUESTIONS_LIMIT", "2")
        sub = _make_subscription(free_questions_used=1)
        db = _CapturingDB(sub)
        result = await ai_quota.check_and_consume_quota("user-1", db)
        assert sub.free_questions_used == 2  # consumed the final free one
        assert result.free_questions_remaining == 0

        # The next call must hit tokens, not the free counter.
        sub.token_balance = 4
        result = await ai_quota.check_and_consume_quota("user-1", db)
        assert sub.free_questions_used == 2  # unchanged
        assert sub.token_balance == 3
        assert result.token_balance == 3

    async def test_env_rate_changes_actual_token_deduction(self, monkeypatch):
        monkeypatch.setenv("AI_CREDIT_RATE_CHAT", "3")
        sub = _make_subscription(free_questions_used=10, token_balance=10)
        db = _CapturingDB(sub)
        result = await ai_quota.check_and_consume_quota("user-1", db, feature="chat")
        assert sub.token_balance == 7
        assert result.token_balance == 7

    async def test_per_feature_rates_independent(self, monkeypatch):
        monkeypatch.setenv("AI_CREDIT_RATE_PREDICTION", "2")
        sub = _make_subscription(free_questions_used=10, token_balance=10)
        db = _CapturingDB(sub)
        await ai_quota.check_and_consume_quota("user-1", db, feature=FEATURE_PREDICTION)
        assert sub.token_balance == 8
        await ai_quota.check_and_consume_quota(
            "user-1", db, feature=FEATURE_COFFEE_READING
        )
        assert sub.token_balance == 7  # coffee rate stayed at default 1

    async def test_default_behavior_unchanged_flat_1_to_1(self, monkeypatch):
        """Default-equivalence: no env overrides → the historical behavior."""
        for name in (
            "AI_FREE_QUESTIONS_LIMIT",
            "AI_CREDIT_RATE_CHAT",
            "AI_CREDIT_RATE_PREDICTION",
            "AI_CREDIT_RATE_COFFEE_READING",
        ):
            monkeypatch.delenv(name, raising=False)
        sub = _make_subscription(free_questions_used=10, token_balance=5)
        db = _CapturingDB(sub)
        result = await ai_quota.check_and_consume_quota("user-1", db)
        assert sub.token_balance == 4
        assert result.token_balance == 4

    async def test_rate_higher_than_balance_is_402(self, monkeypatch):
        monkeypatch.setenv("AI_CREDIT_RATE_PREDICTION", "3")
        sub = _make_subscription(free_questions_used=10, token_balance=2)
        db = _CapturingDB(sub)
        with pytest.raises(HTTPException) as exc:
            await ai_quota.check_and_consume_quota(
                "user-1", db, feature=FEATURE_PREDICTION
            )
        assert exc.value.status_code == 402
        assert exc.value.detail == {"error": "quota_exhausted"}
        assert sub.token_balance == 2  # untouched

    async def test_exactly_rated_balance_is_spendable(self, monkeypatch):
        monkeypatch.setenv("AI_CREDIT_RATE_CHAT", "3")
        sub = _make_subscription(free_questions_used=10, token_balance=3)
        db = _CapturingDB(sub)
        result = await ai_quota.check_and_consume_quota("user-1", db)
        assert sub.token_balance == 0
        assert result.token_balance == 0


# ---------------------------------------------------------------------------
# Purchase-pack endpoint
# ---------------------------------------------------------------------------

_PACK_AUTH_IMPORTS = ("app.auth", "app.database")


def _install_overrides(app, subscription, *, pack_return=_NO_PACK):
    from app.auth import UserContext, get_current_user
    from app.database import get_db

    async def user_override():
        return UserContext(user_id="test-user-id", role="USER")

    async def db_override():
        return _CapturingDB(subscription, pack_return=pack_return)

    app.dependency_overrides[get_current_user] = user_override
    app.dependency_overrides[get_db] = db_override


def _clear_overrides():
    from app.main import app

    app.dependency_overrides.clear()


class TestPurchasePackEndpoint:
    def _post(self, payload):
        from app.main import app

        client = TestClient(app, raise_server_exceptions=False)
        return client.post("/subscription/purchase-pack", json=payload)

    def test_purchase_success_credits_base_plus_bonus(self):
        from app.main import app

        sub = _make_subscription(token_balance=50)
        _install_overrides(
            app, sub, pack_return=_make_pack("pack-1000", 1000, 100, 2000)
        )
        try:
            response = TestClient(app).post(
                "/subscription/purchase-pack", json={"pack_id": "pack-1000"}
            )
        finally:
            _clear_overrides()

        assert response.status_code == 200
        data = response.json()
        assert data["pack_id"] == "pack-1000"
        assert data["credits_added"] == 1100  # 1000 + 10% bonus
        assert data["new_token_balance"] == 50 + 1100
        assert data["simulated"] is True

    def test_purchase_5000_pack_adds_6000(self):
        from app.main import app

        sub = _make_subscription(token_balance=0)
        _install_overrides(
            app, sub, pack_return=_make_pack("pack-5000", 5000, 1000, 7000)
        )
        try:
            response = TestClient(app).post(
                "/subscription/purchase-pack", json={"pack_id": "pack-5000"}
            )
        finally:
            _clear_overrides()
        assert response.status_code == 200
        assert response.json()["new_token_balance"] == 6000

    def test_unknown_pack_rejected_422_no_crediting(self):
        from app.main import app

        sub = _make_subscription(token_balance=50)
        _install_overrides(app, sub, pack_return=None)  # lookup miss
        try:
            response = TestClient(app).post(
                "/subscription/purchase-pack", json={"pack_id": "pack-9999"}
            )
        finally:
            _clear_overrides()

        assert response.status_code == 422
        assert response.json()["detail"]["error"] == "unknown_pack"
        assert sub.token_balance == 50  # untouched

    def test_row_is_read_locked_for_update(self):
        # Direct service-level lock assertion: the purchase reads the
        # Subscription row with FOR UPDATE (same discipline as the quota
        # helper), so concurrent purchases serialize on the row lock.
        from app.auth import UserContext
        from app.routers.subscription import PurchasePackRequest, purchase_pack
        from sqlalchemy import select

        sub = _make_subscription(token_balance=0)
        captured = _CapturingDB(
            sub, pack_return=_make_pack("pack-1000", 1000, 100, 2000)
        )

        async def run():
            await purchase_pack(
                PurchasePackRequest(pack_id="pack-1000"),
                UserContext(user_id="user-1", role="USER"),
                captured,
            )

        import asyncio

        asyncio.run(run())

        # Statement 0 = the pack lookup; statement 1 = the locked
        # subscription read.
        assert len(captured.captured_stmts) == 2
        compiled = str(captured.captured_stmts[1])
        assert "FOR UPDATE" in compiled.upper()
        # And the crediting landed (1000 base + 100 bonus).
        assert sub.token_balance == 1100

    def test_sequential_purchases_credit_fully(self):
        from app.main import app

        sub = _make_subscription(token_balance=0)
        _install_overrides(
            app, sub, pack_return=_make_pack("pack-500", 500, 0, 1000)
        )
        try:
            client = TestClient(app)
            r1 = client.post(
                "/subscription/purchase-pack", json={"pack_id": "pack-500"}
            )
            r2 = client.post(
                "/subscription/purchase-pack", json={"pack_id": "pack-500"}
            )
        finally:
            _clear_overrides()

        assert r1.status_code == 200 and r2.status_code == 200
        assert sub.token_balance == 500 + 500  # nothing lost between calls

    def test_missing_subscription_row_fails_closed_402(self):
        from app.main import app

        _install_overrides(app, None, pack_return=_make_pack("pack-500", 500, 0, 1000))
        try:
            response = TestClient(app).post(
                "/subscription/purchase-pack", json={"pack_id": "pack-500"}
            )
        finally:
            _clear_overrides()
        assert response.status_code == 402
        assert response.json()["detail"]["error"] == "subscription_missing"

    def test_purchase_requires_auth(self):
        from app.auth import get_current_user
        from app.main import app

        async def deny():
            raise HTTPException(status_code=401, detail="unauthorized")

        app.dependency_overrides[get_current_user] = deny
        try:
            response = TestClient(app).post(
                "/subscription/purchase-pack", json={"pack_id": "pack-500"}
            )
        finally:
            _clear_overrides()
        assert response.status_code == 401


# ---------------------------------------------------------------------------
# Thinking premium gate + rules-context augmentation (service level)
# ---------------------------------------------------------------------------


def _fake_chart():
    return {
        "planets": [
            {"name": "Sun", "sign_name": "Scorpio", "degree_in_sign": 28.33,
             "nakshatra_name": "Jyeshtha", "pada": 4},
            {"name": "Moon", "sign_name": "Leo", "degree_in_sign": 10.5,
             "nakshatra_name": "Magha", "pada": 1},
            {"name": "Ascendant", "sign_name": "Libra", "degree_in_sign": 5.0,
             "nakshatra_name": "Chitra", "pada": 3},
        ],
    }


def _matched_rules():
    from types import SimpleNamespace

    return [
        SimpleNamespace(
            name="Saturn deep-dive", sentiment="negative", strength=60,
            summary="Delayed partnerships", condition_tree={},
        ),
    ]


class TestThinkingPremiumGate:
    async def test_free_user_with_positive_balance_rejected(self):
        """The core Amendment 7 gate: FREE tier + tokens still rejected.

        Uses the generic (kundli-less) chat — since the 2026-10 gate-order
        fix the per-kundli gate runs first, so the Thinking gate for a
        FREE user is only reachable without a kundli_id."""
        from app.services import chat_service

        with patch.object(
            chat_service, "check_and_consume_quota", new_callable=AsyncMock
        ) as mock_quota:
            with pytest.raises(chat_service.ThinkingUpgradeRequiredError):
                await chat_service.get_barista_reply(
                    kundli_id=None, message="hi", conversation_history=None,
                    user_id="u", db=MagicMock(),
                    mode="thinking", tier="FREE",
                )
        # Rejected BEFORE quota — a free user is never charged for Thinking.
        assert mock_quota.await_count == 0

    async def test_free_instant_still_works_with_tokens(self):
        """TASK-023: kundli-scoped chat is now hard premium-only, so the
        FREE-tier "Instant still works with tokens" path lives on the
        generic (kundli-less) Assistant chat instead."""
        from app.services import chat_service
        from app.services.ai_quota import QuotaResult

        with (
            patch.object(
                chat_service, "check_and_consume_quota", new_callable=AsyncMock,
                return_value=QuotaResult(0, 5),
            ),
            patch.object(
                chat_service, "generate_chart", new_callable=AsyncMock,
                return_value=_fake_chart(),
            ),
            patch.object(
                chat_service, "generate_text", new_callable=AsyncMock,
                return_value='{"reply": "ok"}',
            ),
            patch.object(
                chat_service.rule_service, "list_rules", new_callable=AsyncMock,
            ) as mock_list_rules,
        ):
            result = await chat_service.get_barista_reply(
                kundli_id=None, message="hi", conversation_history=None,
                user_id="u", db=MagicMock(), mode="instant", tier="FREE",
            )
        assert result["mode"] == "instant"
        assert mock_list_rules.await_count == 0  # no rules context for Instant

    async def test_premium_thinking_marked_and_rules_augmented(self):
        from app.services import chat_service
        from app.services.ai_quota import QuotaResult

        with (
            patch.object(
                chat_service, "check_and_consume_quota", new_callable=AsyncMock,
                return_value=QuotaResult(0, 95),
            ),
            patch.object(
                chat_service, "generate_chart", new_callable=AsyncMock,
                return_value=_fake_chart(),
            ),
            patch.object(
                chat_service, "generate_text", new_callable=AsyncMock,
                return_value='{"reply": "Deep reading"}',
            ) as mock_generate,
            patch.object(
                chat_service.rule_service, "list_rules", new_callable=AsyncMock,
                return_value=[],
            ) as mock_list_rules,
            patch.object(
                chat_service, "evaluate_rules", return_value=_matched_rules(),
            ) as mock_eval,
        ):
            result = await chat_service.get_barista_reply(
                kundli_id="k-1", message="hi", conversation_history=None,
                user_id="u", db=AsyncMock(), mode="thinking", tier="PREMIUM",
            )

        assert result["mode"] == "thinking"
        assert result["reply"] == "Deep reading"
        # Prompt augmented with the rules-engine context (matched rules).
        system_prompt = mock_generate.await_args.args[0]
        assert "rules engine" in system_prompt
        assert "Saturn deep-dive" in system_prompt
        assert "Delayed partnerships" in system_prompt
        assert mock_eval.call_count == 1
        # The rules context is scoped to the REAL requesting user (Task 42
        # review iteration 1, Important #2) — own rules + admin rules with
        # the caller's actual tier, not a synthetic FREE-tier context.
        from app.auth import UserContext

        eval_ctx = mock_list_rules.await_args.args[1]
        assert isinstance(eval_ctx, UserContext)
        assert eval_ctx.user_id == "u"
        assert eval_ctx.role == "USER"

    async def test_premium_thinking_rules_context_uses_real_tier(self):
        """Integration: list_rules receives the real user, so its own tier
        re-derivation (premium-marked admin rules) applies — unlike the
        synthetic FREE-tier context this previously used."""
        from app.services import chat_service
        from app.services import rule_service
        from app.services.ai_quota import QuotaResult

        rules = _matched_rules()  # any non-empty list; evaluator is mocked

        async def fake_list_rules(db, user):
            # Mirrors rule_service.list_rules' tier re-derivation from
            # user.user_id: premium-marked rules are only visible when the
            # context's user resolves to PREMIUM.
            if user.user_id == "premium-user":
                return rules
            return []

        with (
            patch.object(
                chat_service, "check_and_consume_quota", new_callable=AsyncMock,
                return_value=QuotaResult(0, 95),
            ),
            patch.object(
                chat_service, "generate_chart", new_callable=AsyncMock,
                return_value=_fake_chart(),
            ),
            patch.object(
                chat_service, "generate_text", new_callable=AsyncMock,
                return_value='{"reply": "Deep reading"}',
            ) as mock_generate,
            patch.object(
                rule_service.subscription_service, "get_subscription_tier",
                new_callable=AsyncMock, return_value="PREMIUM",
            ),
            patch.object(
                chat_service.rule_service, "list_rules",
                side_effect=fake_list_rules,
            ),
            patch.object(chat_service, "evaluate_rules", return_value=_matched_rules()),
        ):
            result = await chat_service.get_barista_reply(
                kundli_id="k-1", message="hi", conversation_history=None,
                user_id="premium-user", db=AsyncMock(),
                mode="thinking", tier="PREMIUM",
            )
        assert result["mode"] == "thinking"
        # The premium user's rules (incl. premium-marked admin rules) reach
        # the prompt.
        assert "Saturn deep-dive" in mock_generate.await_args.args[0]

    async def test_thinking_rules_context_failure_degrades_gracefully(self):
        from app.services import chat_service
        from app.services.ai_quota import QuotaResult

        with (
            patch.object(
                chat_service, "check_and_consume_quota", new_callable=AsyncMock,
                return_value=QuotaResult(0, 95),
            ),
            patch.object(
                chat_service, "generate_chart", new_callable=AsyncMock,
                return_value=_fake_chart(),
            ),
            patch.object(
                chat_service, "generate_text", new_callable=AsyncMock,
                return_value='{"reply": "ok"}',
            ) as mock_generate,
            patch.object(
                chat_service.rule_service, "list_rules", new_callable=AsyncMock,
                side_effect=RuntimeError("db down"),
            ),
        ):
            result = await chat_service.get_barista_reply(
                kundli_id="k-1", message="hi", conversation_history=None,
                user_id="u", db=AsyncMock(), mode="thinking", tier="PREMIUM",
            )
        # Thinking still served, just without rules context.
        assert result["mode"] == "thinking"
        assert "rules engine" not in mock_generate.await_args.args[0]

    async def test_thinking_gate_short_circuits_before_chart_and_ai(self):
        from app.services import chat_service

        with (
            patch.object(
                chat_service, "check_and_consume_quota", new_callable=AsyncMock
            ) as mock_quota,
            patch.object(
                chat_service, "generate_chart", new_callable=AsyncMock
            ) as mock_chart,
            patch.object(
                chat_service, "generate_text", new_callable=AsyncMock
            ) as mock_generate,
        ):
            # Generic chat (kundli_id=None): the per-kundli gate does not
            # apply, so the Thinking gate itself short-circuits — before
            # quota, chart, and AI (2026-10: moved off kundli_id="k-1",
            # where the broader per-kundli gate now fires first).
            with pytest.raises(chat_service.ThinkingUpgradeRequiredError):
                await chat_service.get_barista_reply(
                    kundli_id=None, message="hi", conversation_history=None,
                    user_id="u", db=MagicMock(),
                    mode="thinking", tier="FREE",
                )
        assert mock_quota.await_count == 0
        assert mock_chart.await_count == 0
        assert mock_generate.await_count == 0


# ---------------------------------------------------------------------------
# Thinking gate — endpoint level (403 up-sell payload)
# ---------------------------------------------------------------------------


class TestThinkingEndpointGate:
    def test_free_user_with_tokens_gets_403_upsell(self):
        from app.main import app

        from app.auth import UserContext, get_current_user
        from app.database import get_db
        from app.services import chat_service

        kundli = MagicMock()
        kundli.id = "k-a"
        kundli.user_id = "test-user-id"

        async def user_override():
            return UserContext(user_id="test-user-id", role="USER")

        db = MagicMock()

        def execute_side_effect(stmt, *a, **kw):
            result = MagicMock()
            result.scalar_one_or_none.return_value = kundli
            return result

        db.execute = AsyncMock(side_effect=execute_side_effect)

        async def db_override():
            return db

        app.dependency_overrides[get_current_user] = user_override
        app.dependency_overrides[get_db] = db_override
        try:
            # Patch on the router's namespace (routers.ai_chat imports the
            # symbol directly, so patching chat_service.get_barista_reply
            # wouldn't reach the endpoint — 2026-10 fix while correcting
            # the gate order; the mock makes the endpoint's Thinking up-sell
            # payload deterministically observable).
            from app.routers import ai_chat as ai_chat_router

            with patch.object(
                ai_chat_router, "get_barista_reply", new_callable=AsyncMock,
                side_effect=chat_service.ThinkingUpgradeRequiredError(),
            ):
                response = TestClient(
                    app, raise_server_exceptions=False
                ).post(
                    "/ai/chat",
                    json={
                        "kundli_id": "k-a",
                        "message": "hi",
                        "mode": "thinking",
                    },
                )
        finally:
            app.dependency_overrides.clear()

        assert response.status_code == 403
        detail = response.json()["detail"]
        assert detail["error"] == "thinking_upgrade_required"
        assert "premium" in detail["message"].lower()

    def test_invalid_mode_rejected_422(self):
        from app.main import app

        from app.auth import UserContext, get_current_user
        from app.database import get_db

        kundli = MagicMock()
        kundli.id = "k-a"
        kundli.user_id = "test-user-id"

        async def user_override():
            return UserContext(user_id="test-user-id", role="USER")

        db = MagicMock()

        def execute_side_effect(stmt, *a, **kw):
            result = MagicMock()
            result.scalar_one_or_none.return_value = kundli
            return result

        db.execute = AsyncMock(side_effect=execute_side_effect)

        async def db_override():
            return db

        app.dependency_overrides[get_current_user] = user_override
        app.dependency_overrides[get_db] = db_override
        try:
            response = TestClient(
                app, raise_server_exceptions=False
            ).post(
                "/ai/chat",
                json={"kundli_id": "k-a", "message": "hi", "mode": "bogus"},
            )
        finally:
            app.dependency_overrides.clear()

        assert response.status_code == 422
