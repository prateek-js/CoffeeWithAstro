"""
Tests for agent tokens and the get_agent_user dependency (TASK-053, Phase 1).

Covers: agent token rejected by get_current_user; web/mobile token rejected by
get_agent_user; missing/wrong scope; expired token; wrong aud; token signed
with SECRET_KEY instead of the agent key; revoked grant; token scope not in
grant; plus grant ownership mismatch, unknown grant and the config guard.

Uses a throwaway FastAPI app (no production routes exist yet; Phases 2-3 own
them) with a scripted FakeDB standing in for the agent_grants lookup.
"""
from __future__ import annotations

import time
from datetime import datetime, timezone
from types import SimpleNamespace

import pytest
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient
from jose import jwt
from pydantic import ValidationError

from app.agent_auth import (
    AGENT_AUDIENCE,
    ALL_SCOPES,
    SCOPE_CHARTS_DELETE,
    SCOPE_CHARTS_READ,
    SCOPE_CHARTS_WRITE,
    SCOPE_CHAT,
    SCOPE_QUESTIONS_WRITE,
    SCOPE_READINGS_READ,
    AgentContext,
    get_agent_user,
    mint_agent_token,
)
from app.auth import JWT_ALGORITHM, UserContext, get_current_user
from app.config import (
    _PLACEHOLDER_AGENT_SECRET,
    _PLACEHOLDER_SECRET,
    Settings,
    settings,
)
from app.database import get_db
from app.models.agent_grant import AgentGrant
from tests.conftest import FakeDB, FakeResult


class IdentityFakeDB(FakeDB):
    """FakeDB with the raw-row mapping API used for integration identities."""

    def __init__(self, returns):
        super().__init__(returns)
        self.parameters = []

    async def execute(self, stmt, *args, **kwargs):
        self.parameters.append(args[0] if args else kwargs)
        result = await super().execute(stmt, *args, **kwargs)
        return IdentityFakeResult(result)


class IdentityFakeResult:
    def __init__(self, result: FakeResult):
        self._result = result

    def scalar_one_or_none(self):
        return self._result.scalar_one_or_none()

    def mappings(self):
        return self

    def first(self):
        return self._result._value


USER_ID = "user-1"
CLIENT_ID = "client-1"
GRANT_ID = "grant-1"


def _grant(
    scopes: str = "chat charts:read",
    user_id: str = USER_ID,
    client_id: str = CLIENT_ID,
    revoked_at=None,
) -> AgentGrant:
    return AgentGrant(
        id=GRANT_ID,
        user_id=user_id,
        client_id=client_id,
        scopes=scopes,
        revoked_at=revoked_at,
    )


def _agent_token(**overrides) -> str:
    kwargs = dict(
        user_id=USER_ID,
        client_id=CLIENT_ID,
        grant_id=GRANT_ID,
        scopes=[SCOPE_CHAT],
    )
    kwargs.update(overrides)
    return mint_agent_token(**kwargs)


def _raw_token(key: str, **claims) -> str:
    payload = {
        "aud": AGENT_AUDIENCE,
        "sub": USER_ID,
        "scope": SCOPE_CHAT,
        "client_id": CLIENT_ID,
        "grant_id": GRANT_ID,
        "iat": int(time.time()),
        "exp": int(time.time()) + 3600,
    }
    payload.update(claims)
    payload = {k: v for k, v in payload.items() if v is not None}
    return jwt.encode(payload, key, algorithm=JWT_ALGORITHM)


def _web_token(role: str = "USER") -> str:
    """The full web/mobile token shape from frontend/lib/backend-token.ts."""
    return jwt.encode(
        {"sub": USER_ID, "role": role, "exp": int(time.time()) + 3600},
        settings.SECRET_KEY,
        algorithm=JWT_ALGORITHM,
    )


def _bearer(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def client_and_db():
    app = FastAPI()

    @app.get("/agent/chat")
    async def agent_chat(agent: AgentContext = Depends(get_agent_user(SCOPE_CHAT))):
        return {
            "user_id": agent.user_id,
            "client_id": agent.client_id,
            "grant_id": agent.grant_id,
            "scopes": sorted(agent.scopes),
        }

    @app.get("/agent/charts")
    async def agent_charts(
        agent: AgentContext = Depends(get_agent_user(SCOPE_CHARTS_READ)),
    ):
        return {"ok": True}

    @app.get("/agent/write-chart")
    async def agent_write_chart(
        agent: AgentContext = Depends(get_agent_user(SCOPE_CHARTS_WRITE)),
    ):
        return {"account_kind": agent.account_kind}

    @app.get("/agent/write-question")
    async def agent_write_question(
        agent: AgentContext = Depends(get_agent_user(SCOPE_QUESTIONS_WRITE)),
    ):
        return {"account_kind": agent.account_kind}

    @app.get("/agent/delete-chart")
    async def agent_delete_chart(
        agent: AgentContext = Depends(get_agent_user(SCOPE_CHARTS_DELETE)),
    ):
        return {"account_kind": agent.account_kind}

    @app.get("/web/me")
    async def web_me(user: UserContext = Depends(get_current_user)):
        return {"user_id": user.user_id}

    db = IdentityFakeDB([_grant()])

    async def fake_get_db():
        yield db

    app.dependency_overrides[get_db] = fake_get_db
    return TestClient(app, raise_server_exceptions=False), db


class TestScopesAndMinting:
    def test_scope_constants(self):
        assert ALL_SCOPES == {
            "chat",
            "charts:read",
            "readings:read",
            "charts:write",
            "questions:write",
            "charts:delete",
        }
        assert SCOPE_READINGS_READ == "readings:read"
        assert SCOPE_CHARTS_WRITE == "charts:write"
        assert SCOPE_QUESTIONS_WRITE == "questions:write"
        assert SCOPE_CHARTS_DELETE == "charts:delete"

    def test_mint_carries_required_claims(self):
        token = _agent_token(scopes=[SCOPE_CHARTS_READ, SCOPE_CHAT])
        claims = jwt.decode(
            token,
            settings.AGENT_TOKEN_SECRET,
            algorithms=[JWT_ALGORITHM],
            audience=AGENT_AUDIENCE,
        )
        assert claims["aud"] == "cwa-agent"
        assert claims["sub"] == USER_ID
        assert claims["client_id"] == CLIENT_ID
        assert claims["grant_id"] == GRANT_ID
        assert claims["scope"] == "charts:read chat"
        assert 3500 < claims["exp"] - int(time.time()) <= 3600

    def test_integration_mint_adds_account_claim(self):
        token = _agent_token(scopes=[SCOPE_CHARTS_WRITE], account_kind="INTEGRATION")
        claims = jwt.decode(
            token,
            settings.AGENT_TOKEN_SECRET,
            algorithms=[JWT_ALGORITHM],
            audience=AGENT_AUDIENCE,
        )
        assert claims["account_kind"] == "INTEGRATION"
        assert claims["scope"] == "charts:write"

    def test_personal_mint_omits_account_claim(self):
        claims = jwt.decode(
            _agent_token(),
            settings.AGENT_TOKEN_SECRET,
            algorithms=[JWT_ALGORITHM],
            audience=AGENT_AUDIENCE,
        )
        assert "account_kind" not in claims

    @pytest.mark.parametrize(
        "scope", [SCOPE_CHARTS_WRITE, SCOPE_QUESTIONS_WRITE, SCOPE_CHARTS_DELETE]
    )
    def test_personal_mint_rejects_write_scopes(self, scope):
        with pytest.raises(ValueError, match="integration"):
            _agent_token(scopes=[scope])
        with pytest.raises(ValueError, match="integration"):
            _agent_token(scopes=[scope], account_kind="PERSONAL")

    def test_agent_context_defaults_to_personal_for_old_tokens(self):
        context = AgentContext(
            user_id=USER_ID,
            client_id=CLIENT_ID,
            grant_id=GRANT_ID,
            scopes=frozenset({SCOPE_CHAT}),
        )
        assert context.account_kind == "PERSONAL"

    def test_mint_rejects_unknown_or_empty_scopes(self):
        with pytest.raises(ValueError):
            _agent_token(scopes=["chat", "admin"])
        with pytest.raises(ValueError):
            _agent_token(scopes=[])

    def test_get_agent_user_rejects_unknown_required_scope(self):
        with pytest.raises(ValueError):
            get_agent_user("admin")


class TestHappyPath:
    def test_valid_token_and_grant_returns_context(self, client_and_db):
        client, _ = client_and_db
        resp = client.get("/agent/chat", headers=_bearer(_agent_token()))
        assert resp.status_code == 200
        assert resp.json() == {
            "user_id": USER_ID,
            "client_id": CLIENT_ID,
            "grant_id": GRANT_ID,
            "scopes": ["chat"],
        }


class TestIntegrationIdentity:
    @pytest.mark.parametrize(
        ("scope", "path"),
        [
            (SCOPE_CHARTS_WRITE, "/agent/write-chart"),
            (SCOPE_QUESTIONS_WRITE, "/agent/write-question"),
            (SCOPE_CHARTS_DELETE, "/agent/delete-chart"),
        ],
    )
    def test_enabled_integration_can_use_an_explicit_write_scope(
        self, client_and_db, scope, path
    ):
        client, db = client_and_db
        db._returns = [
            _grant(scopes=scope),
            {"accountKind": "INTEGRATION", "disabledAt": None},
        ]
        token = _agent_token(scopes=[scope], account_kind="INTEGRATION")

        resp = client.get(path, headers=_bearer(token))

        assert resp.status_code == 200
        assert resp.json() == {"account_kind": "INTEGRATION"}
        assert len(db.statements) == 2
        statement = str(db.statements[1])
        assert 'SELECT "accountKind", "disabledAt" FROM users' in statement
        assert "id = :user_id" in statement
        assert db.parameters[1] == {"user_id": USER_ID}

    @pytest.mark.parametrize(
        "owner",
        [
            None,
            {"accountKind": "PERSONAL", "disabledAt": None},
            {
                "accountKind": "INTEGRATION",
                "disabledAt": datetime(2026, 12, 29, tzinfo=timezone.utc),
            },
        ],
    )
    def test_integration_claim_requires_an_enabled_integration_owner(
        self, client_and_db, owner
    ):
        client, db = client_and_db
        db._returns = [_grant(scopes=SCOPE_CHARTS_WRITE), owner]
        token = _agent_token(scopes=[SCOPE_CHARTS_WRITE], account_kind="INTEGRATION")

        resp = client.get("/agent/write-chart", headers=_bearer(token))

        assert resp.status_code == 401

    @pytest.mark.parametrize("account_kind", [None, "PERSONAL"])
    def test_write_scope_is_rejected_for_personal_or_legacy_context_even_with_altered_grant(
        self, client_and_db, account_kind
    ):
        client, db = client_and_db
        db._returns = [_grant(scopes=SCOPE_CHARTS_WRITE)]
        token = _raw_token(
            settings.AGENT_TOKEN_SECRET,
            scope=SCOPE_CHARTS_WRITE,
            account_kind=account_kind,
        )

        resp = client.get("/agent/write-chart", headers=_bearer(token))

        assert resp.status_code == 401
        assert len(db.statements) == 1

    def test_integration_claim_with_missing_required_scope_is_still_403(
        self, client_and_db
    ):
        client, db = client_and_db
        token = _agent_token(scopes=[SCOPE_CHAT], account_kind="INTEGRATION")

        resp = client.get("/agent/write-chart", headers=_bearer(token))

        assert resp.status_code == 403
        assert db.statements == []

    def test_old_token_keeps_read_behavior_without_owner_lookup(self, client_and_db):
        client, db = client_and_db
        token = _raw_token(settings.AGENT_TOKEN_SECRET, scope=SCOPE_CHAT)

        resp = client.get("/agent/chat", headers=_bearer(token))

        assert resp.status_code == 200
        assert len(db.statements) == 1


class TestTokenTypeIsolation:
    def test_agent_token_rejected_by_get_current_user(self, client_and_db):
        client, _ = client_and_db
        resp = client.get("/web/me", headers=_bearer(_agent_token()))
        assert resp.status_code == 401

    def test_agent_token_rejected_by_get_current_user_even_if_keys_equal(
        self, client_and_db, monkeypatch
    ):
        # Defence in depth: with a (mis)configured shared key the signature
        # check passes, but the aud claim / missing role must still reject it.
        client, _ = client_and_db
        monkeypatch.setattr(settings, "AGENT_TOKEN_SECRET", settings.SECRET_KEY)
        resp = client.get("/web/me", headers=_bearer(_agent_token()))
        assert resp.status_code == 401

    def test_web_token_rejected_by_get_agent_user(self, client_and_db):
        client, _ = client_and_db
        for role in ("USER", "ADMIN"):
            resp = client.get("/agent/chat", headers=_bearer(_web_token(role)))
            assert resp.status_code == 401

    def test_web_token_rejected_by_get_agent_user_even_if_keys_equal(
        self, client_and_db, monkeypatch
    ):
        client, _ = client_and_db
        monkeypatch.setattr(settings, "AGENT_TOKEN_SECRET", settings.SECRET_KEY)
        resp = client.get("/agent/chat", headers=_bearer(_web_token("ADMIN")))
        assert resp.status_code == 401

    def test_agent_shaped_token_signed_with_secret_key_rejected(self, client_and_db):
        client, _ = client_and_db
        token = _raw_token(settings.SECRET_KEY)
        resp = client.get("/agent/chat", headers=_bearer(token))
        assert resp.status_code == 401

    def test_agent_key_differs_from_secret_key_by_default(self):
        assert settings.AGENT_TOKEN_SECRET != settings.SECRET_KEY


class TestTokenValidation:
    def test_missing_authorization_header(self, client_and_db):
        client, _ = client_and_db
        assert client.get("/agent/chat").status_code == 401

    def test_garbage_token(self, client_and_db):
        client, _ = client_and_db
        assert client.get("/agent/chat", headers=_bearer("nope")).status_code == 401

    def test_expired_token(self, client_and_db):
        client, _ = client_and_db
        token = _agent_token(expires_in=-10)
        assert client.get("/agent/chat", headers=_bearer(token)).status_code == 401

    def test_wrong_audience(self, client_and_db):
        client, _ = client_and_db
        token = _raw_token(settings.AGENT_TOKEN_SECRET, aud="something-else")
        assert client.get("/agent/chat", headers=_bearer(token)).status_code == 401

    def test_missing_audience(self, client_and_db):
        client, _ = client_and_db
        token = _raw_token(settings.AGENT_TOKEN_SECRET, aud=None)
        assert client.get("/agent/chat", headers=_bearer(token)).status_code == 401

    @pytest.mark.parametrize("claim", ["sub", "scope", "client_id", "grant_id"])
    def test_missing_required_claim(self, client_and_db, claim):
        client, _ = client_and_db
        token = _raw_token(settings.AGENT_TOKEN_SECRET, **{claim: None})
        assert client.get("/agent/chat", headers=_bearer(token)).status_code == 401


class TestScopeEnforcement:
    def test_token_without_required_scope_is_403(self, client_and_db):
        client, _ = client_and_db
        # Token holds only "chat"; /agent/charts needs "charts:read".
        resp = client.get("/agent/charts", headers=_bearer(_agent_token()))
        assert resp.status_code == 403

    def test_scope_prefix_is_not_a_match(self, client_and_db):
        client, _ = client_and_db
        token = _raw_token(settings.AGENT_TOKEN_SECRET, scope="chat:extra")
        assert client.get("/agent/chat", headers=_bearer(token)).status_code == 403

    def test_token_scope_not_in_grant_is_401(self, client_and_db):
        client, db = client_and_db
        db._returns = [_grant(scopes="chat")]
        token = _agent_token(scopes=[SCOPE_CHAT, SCOPE_CHARTS_READ])
        resp = client.get("/agent/chat", headers=_bearer(token))
        assert resp.status_code == 401

    def test_required_scope_in_token_but_removed_from_grant(self, client_and_db):
        client, db = client_and_db
        db._returns = [_grant(scopes="charts:read")]
        resp = client.get("/agent/chat", headers=_bearer(_agent_token()))
        assert resp.status_code == 401

    def test_token_with_subset_of_grant_scopes_is_ok(self, client_and_db):
        client, db = client_and_db
        db._returns = [_grant(scopes="chat charts:read readings:read")]
        resp = client.get("/agent/chat", headers=_bearer(_agent_token()))
        assert resp.status_code == 200


class TestGrantChecks:
    def test_revoked_grant_is_rejected_immediately(self, client_and_db):
        client, db = client_and_db
        token = _agent_token()
        assert client.get("/agent/chat", headers=_bearer(token)).status_code == 200
        db._returns = [_grant(revoked_at=datetime.now(timezone.utc))]
        resp = client.get("/agent/chat", headers=_bearer(token))
        assert resp.status_code == 401

    def test_unknown_grant(self, client_and_db):
        client, db = client_and_db
        db._returns = [None]
        resp = client.get("/agent/chat", headers=_bearer(_agent_token()))
        assert resp.status_code == 401

    def test_grant_belonging_to_another_user(self, client_and_db):
        client, db = client_and_db
        db._returns = [_grant(user_id="someone-else")]
        resp = client.get("/agent/chat", headers=_bearer(_agent_token()))
        assert resp.status_code == 401

    def test_grant_for_another_client(self, client_and_db):
        client, db = client_and_db
        db._returns = [_grant(client_id="other-client")]
        resp = client.get("/agent/chat", headers=_bearer(_agent_token()))
        assert resp.status_code == 401

    def test_grant_is_queried_on_every_request(self, client_and_db):
        client, db = client_and_db
        token = _agent_token()
        for _ in range(3):
            client.get("/agent/chat", headers=_bearer(token))
        assert len(db.statements) == 3


class TestConfigGuard:
    def test_dev_placeholder_allowed_without_database(self):
        s = Settings(DATABASE_URL="", AGENT_TOKEN_SECRET=_PLACEHOLDER_AGENT_SECRET)
        assert s.AGENT_TOKEN_SECRET == _PLACEHOLDER_AGENT_SECRET

    def test_placeholder_rejected_in_deployment(self):
        with pytest.raises(ValidationError):
            Settings(
                DATABASE_URL="postgresql://x/y",
                SECRET_KEY="a-real-secret",
                CHART_PAYLOAD_KEY="Zm9vYmFyYmF6cXV4Zm9vYmFyYmF6cXV4Zm9vYmFyYmE=",
            )

    def test_agent_secret_equal_to_secret_key_rejected_in_deployment(self):
        with pytest.raises(ValidationError):
            Settings(
                DATABASE_URL="postgresql://x/y",
                SECRET_KEY="a-real-secret",
                AGENT_TOKEN_SECRET="a-real-secret",
                CHART_PAYLOAD_KEY="Zm9vYmFyYmF6cXV4Zm9vYmFyYmF6cXV4Zm9vYmFyYmE=",
            )

    def test_distinct_real_secret_accepted_in_deployment(self):
        s = Settings(
            DATABASE_URL="postgresql://x/y",
            SECRET_KEY="a-real-secret",
            AGENT_TOKEN_SECRET="a-different-real-secret",
            PARTNER_IDEMPOTENCY_HMAC_SECRET="a-partner-idempotency-secret-for-tests",
            CHART_PAYLOAD_KEY="Zm9vYmFyYmF6cXV4Zm9vYmFyYmF6cXV4Zm9vYmFyYmE=",
        )
        assert s.AGENT_TOKEN_SECRET == "a-different-real-secret"
