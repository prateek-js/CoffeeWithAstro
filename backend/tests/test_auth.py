"""
Tests for the JWT verification dependency (app/auth.py).

Covers:
- get_current_user returns a UserContext for a fabricated, validly-signed token
- get_current_user raises 401 for a missing Authorization header
- get_current_user raises 401 for a token with an invalid signature
  (including the "secret mismatch between frontend and backend" scenario)
- get_current_user raises 401 for an expired token
- get_current_user raises 401 for a token missing required claims
- End-to-end: GET /chart/{kundli_id} returns 401 with no header / bad token,
  and proceeds past auth (any non-401 status) with a valid token
"""
from __future__ import annotations

import time
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi import HTTPException
from fastapi.security import HTTPAuthorizationCredentials
from fastapi.testclient import TestClient
from jose import jwt

from app.auth import JWT_ALGORITHM, UserContext, decode_token, get_current_user
from app.config import settings

VALID_SECRET = settings.SECRET_KEY


def _make_token(
    secret: str = VALID_SECRET,
    user_id: str = "user-123",
    role: str = "ADMIN",
    expires_in: int = 3600,
    algorithm: str = JWT_ALGORITHM,
    **extra_claims,
) -> str:
    """Fabricate a JWT matching the shape Auth.js v5's jwt() callback issues."""
    payload = {
        "sub": user_id,
        "role": role,
        "iat": int(time.time()),
        "exp": int(time.time()) + expires_in,
        **extra_claims,
    }
    return jwt.encode(payload, secret, algorithm=algorithm)


def _credentials(token: str) -> HTTPAuthorizationCredentials:
    return HTTPAuthorizationCredentials(scheme="Bearer", credentials=token)


class TestDecodeToken:
    """Tests for the lower-level decode_token() helper."""

    def test_decode_token_returns_payload_for_valid_token(self):
        token = _make_token(user_id="user-abc", role="USER")
        payload = decode_token(token)
        assert payload["sub"] == "user-abc"
        assert payload["role"] == "USER"

    def test_decode_token_raises_401_for_invalid_signature(self):
        """A token signed with a different secret (frontend/backend AUTH_SECRET
        mismatch) must be rejected with 401, not silently accepted."""
        token = _make_token(secret="a-completely-different-secret")
        with pytest.raises(HTTPException) as exc_info:
            decode_token(token)
        assert exc_info.value.status_code == 401

    def test_decode_token_raises_401_for_expired_token(self):
        token = _make_token(expires_in=-3600)  # already expired
        with pytest.raises(HTTPException) as exc_info:
            decode_token(token)
        assert exc_info.value.status_code == 401

    def test_decode_token_raises_401_for_malformed_token(self):
        with pytest.raises(HTTPException) as exc_info:
            decode_token("not-a-real-jwt")
        assert exc_info.value.status_code == 401

    def test_decode_token_raises_401_for_empty_token(self):
        with pytest.raises(HTTPException) as exc_info:
            decode_token("")
        assert exc_info.value.status_code == 401


class TestGetCurrentUser:
    """Tests for the get_current_user FastAPI dependency."""

    @pytest.mark.asyncio
    async def test_returns_user_context_for_valid_token(self):
        token = _make_token(user_id="user-xyz", role="ADMIN")
        user = await get_current_user(credentials=_credentials(token))
        assert isinstance(user, UserContext)
        assert user.user_id == "user-xyz"
        assert user.role == "ADMIN"

    @pytest.mark.asyncio
    async def test_raises_401_when_credentials_are_none(self):
        """No Authorization header present at all → credentials is None."""
        with pytest.raises(HTTPException) as exc_info:
            await get_current_user(credentials=None)
        assert exc_info.value.status_code == 401

    @pytest.mark.asyncio
    async def test_raises_401_for_invalid_signature(self):
        token = _make_token(secret="wrong-secret")
        with pytest.raises(HTTPException) as exc_info:
            await get_current_user(credentials=_credentials(token))
        assert exc_info.value.status_code == 401

    @pytest.mark.asyncio
    async def test_raises_401_for_expired_token(self):
        token = _make_token(expires_in=-60)
        with pytest.raises(HTTPException) as exc_info:
            await get_current_user(credentials=_credentials(token))
        assert exc_info.value.status_code == 401

    @pytest.mark.asyncio
    async def test_raises_401_when_sub_claim_missing(self):
        # Build a token without "sub" by signing a custom payload directly.
        payload = {"role": "USER", "exp": int(time.time()) + 3600}
        token = jwt.encode(payload, VALID_SECRET, algorithm=JWT_ALGORITHM)
        with pytest.raises(HTTPException) as exc_info:
            await get_current_user(credentials=_credentials(token))
        assert exc_info.value.status_code == 401

    @pytest.mark.asyncio
    async def test_raises_401_when_role_claim_missing(self):
        payload = {"sub": "user-1", "exp": int(time.time()) + 3600}
        token = jwt.encode(payload, VALID_SECRET, algorithm=JWT_ALGORITHM)
        with pytest.raises(HTTPException) as exc_info:
            await get_current_user(credentials=_credentials(token))
        assert exc_info.value.status_code == 401


class TestChartEndpointAuthEnforcement:
    """End-to-end: chart endpoints reject unauthenticated/invalid requests."""

    def _client(self):
        from app.main import app

        return TestClient(app, raise_server_exceptions=False)

    def test_get_chart_returns_401_with_no_authorization_header(self):
        client = self._client()
        response = client.get("/chart/some-kundli-id")
        assert response.status_code == 401

    def test_get_chart_returns_401_with_invalid_token(self):
        client = self._client()
        response = client.get(
            "/chart/some-kundli-id",
            headers={"Authorization": "Bearer not-a-real-jwt"},
        )
        assert response.status_code == 401

    def test_get_chart_returns_401_with_expired_token(self):
        client = self._client()
        token = _make_token(expires_in=-60)
        response = client.get(
            "/chart/some-kundli-id",
            headers={"Authorization": f"Bearer {token}"},
        )
        assert response.status_code == 401

    def test_get_chart_passes_auth_with_valid_token(self):
        """A valid token must clear the auth dependency — the request then
        proceeds to the DB/kundli lookup (mocked here to isolate the auth
        check), returning 404 rather than 401."""
        from app.database import get_db
        from app.main import app

        async def mock_get_db():
            db = AsyncMock()
            mock_result = MagicMock()
            mock_result.scalar_one_or_none.return_value = None
            db.execute = AsyncMock(return_value=mock_result)
            yield db

        app.dependency_overrides[get_db] = mock_get_db
        try:
            token = _make_token()
            client = TestClient(app, raise_server_exceptions=False)
            response = client.get(
                "/chart/some-kundli-id",
                headers={"Authorization": f"Bearer {token}"},
            )
        finally:
            app.dependency_overrides = {}

        assert response.status_code == 404

    def test_post_chart_returns_401_with_no_authorization_header(self):
        client = self._client()
        response = client.post(
            "/chart", json={"kundli_id": "some-id", "house_system": "P"}
        )
        assert response.status_code == 401


class TestSecretKeyFailFast:
    """
    Config gate (review #1): a placeholder SECRET_KEY must fail the boot in
    deployment contexts (DATABASE_URL configured) — an unset/misnamed env
    var would otherwise silently verify JWTs against a public string. Local
    dev / CI (no DATABASE_URL) keeps the placeholder so tests can mint
    tokens without env setup.
    """

    def _build(self, **overrides) -> "Settings":
        from app.config import Settings

        values = {
            "DATABASE_URL": "postgresql+asyncpg://u:p@localhost:5432/app",
            "SECRET_KEY": "a-real-64-char-secret-value-for-tests-0123456789abcdef",
            # 32 random bytes, base64 — a real (non-placeholder) value so
            # these SECRET_KEY/ALLOWED_ORIGINS tests aren't tripped up by the
            # CHART_PAYLOAD_KEY deployment-gate validator.
            "CHART_PAYLOAD_KEY": "wZ4o1s0m0c2e8yqzr3n2j0mZs+6MTd6WQPfL8+4t0zY=",
            # Real, distinct agent-token key (TASK-053) for the same reason.
            "AGENT_TOKEN_SECRET": "a-distinct-agent-token-secret-for-tests-9876543210",
            "PARTNER_IDEMPOTENCY_HMAC_SECRET": "a-partner-idempotency-secret-for-auth-tests",
            "ALLOWED_ORIGINS": "http://localhost:3000",
        }
        values.update(overrides)
        # _env_file=None keeps the validator from picking up a local .env.
        return Settings(**values, _env_file=None)

    def test_placeholder_secret_rejected_when_database_configured(self):
        with pytest.raises(Exception) as exc_info:
            self._build(SECRET_KEY="change-me-in-production")
        assert "SECRET_KEY" in str(exc_info.value)

    def test_empty_secret_rejected_when_database_configured(self):
        with pytest.raises(Exception) as exc_info:
            self._build(SECRET_KEY="")
        assert "SECRET_KEY" in str(exc_info.value)

    def test_placeholder_secret_allowed_without_database(self):
        # Local dev / CI: no DATABASE_URL → placeholder is fine.
        built = self._build(DATABASE_URL="", SECRET_KEY="change-me-in-production")
        assert built.SECRET_KEY == "change-me-in-production"

    def test_real_secret_accepted_when_database_configured(self):
        built = self._build()
        assert built.SECRET_KEY.startswith("a-real-64-char")

    def test_wildcard_origins_rejected_by_get_allowed_origins_list(self):
        # Starlette's CORSMiddleware forbids "*" with allow_credentials=True;
        # make that explicit and fail loudly instead of relying on the library.
        built = self._build(ALLOWED_ORIGINS="*")
        with pytest.raises(ValueError) as exc_info:
            built.get_allowed_origins_list()
        assert "ALLOWED_ORIGINS" in str(exc_info.value)

    def test_mixed_origin_list_with_star_also_rejected(self):
        built = self._build(ALLOWED_ORIGINS="http://localhost:3000, *")
        with pytest.raises(ValueError):
            built.get_allowed_origins_list()

    def test_normal_origin_list_unchanged(self):
        built = self._build(ALLOWED_ORIGINS="http://localhost:3000, https://app.example.com")
        assert built.get_allowed_origins_list() == [
            "http://localhost:3000",
            "https://app.example.com",
        ]
