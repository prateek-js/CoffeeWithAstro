"""
Scoped tokens for user-connected third-party agents (TASK-053, Phase 1).

An agent token is deliberately a DIFFERENT token type from the full web/mobile
backend token that `app.auth.get_current_user` accepts:

  web/mobile token : HS256, key SECRET_KEY,        claims sub + role, no aud
  agent token      : HS256, key AGENT_TOKEN_SECRET, aud="cwa-agent",
                     claims sub, scope, client_id, grant_id, exp (~1h)

Isolation holds on three independent layers, so no single misconfiguration
makes one token usable as the other:
  1. different signing keys (config.py never falls back to SECRET_KEY outside
     the dev/test placeholder; the placeholders themselves differ),
  2. the agent verifier requires aud="cwa-agent" (web tokens have no aud),
  3. get_current_user requires a `role` claim and python-jose rejects any token
     carrying `aud` when no audience is expected (agent tokens fail there).

`get_agent_user(scope)` additionally re-reads the `agent_grants` row on EVERY
request (not just at mint time), so revoking a grant invalidates its tokens
immediately.

Status codes: 401 = the credential is not (or no longer) valid (bad/expired
token, wrong aud, unknown/revoked grant, token exceeds its grant);
403 = valid credential that lacks the scope this endpoint needs.
"""
from __future__ import annotations

import time
from typing import Iterable, Optional

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials
from jose import JWTError, jwt
from pydantic import BaseModel
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import JWT_ALGORITHM, _bearer_scheme, _unauthorized
from app.config import settings
from app.database import get_db
from app.models.agent_grant import AgentGrant

AGENT_AUDIENCE = "cwa-agent"
AGENT_TOKEN_TTL_SECONDS = 3600

SCOPE_CHAT = "chat"
SCOPE_CHARTS_READ = "charts:read"
SCOPE_READINGS_READ = "readings:read"
SCOPE_CHARTS_WRITE = "charts:write"
SCOPE_QUESTIONS_WRITE = "questions:write"
SCOPE_CHARTS_DELETE = "charts:delete"
PARTNER_WRITE_SCOPES: frozenset[str] = frozenset(
    {SCOPE_CHARTS_WRITE, SCOPE_QUESTIONS_WRITE, SCOPE_CHARTS_DELETE}
)
ALL_SCOPES: frozenset[str] = frozenset(
    {
        SCOPE_CHAT,
        SCOPE_CHARTS_READ,
        SCOPE_READINGS_READ,
        *PARTNER_WRITE_SCOPES,
    }
)

_REQUIRED_CLAIMS = ("sub", "scope", "client_id", "grant_id", "exp", "aud")


class AgentContext(BaseModel):
    """Authenticated agent identity: the user it acts for and its grant."""

    user_id: str
    client_id: str
    grant_id: str
    scopes: frozenset[str]
    account_kind: str = "PERSONAL"


def mint_agent_token(
    *,
    user_id: str,
    client_id: str,
    grant_id: str,
    scopes: Iterable[str],
    account_kind: str = "PERSONAL",
    expires_in: int = AGENT_TOKEN_TTL_SECONDS,
) -> str:
    """Sign an agent token with AGENT_TOKEN_SECRET. Rejects unknown scopes."""
    scope_list = sorted(set(scopes))
    unknown = [s for s in scope_list if s not in ALL_SCOPES]
    if unknown:
        raise ValueError(f"Unknown agent scope(s): {', '.join(unknown)}")
    if not scope_list:
        raise ValueError("An agent token needs at least one scope")
    if account_kind not in {"PERSONAL", "INTEGRATION"}:
        raise ValueError("Unknown agent account kind")
    if account_kind != "INTEGRATION" and PARTNER_WRITE_SCOPES.intersection(scope_list):
        raise ValueError("Partner write scopes require an enabled integration account")
    now = int(time.time())
    payload = {
        "aud": AGENT_AUDIENCE,
        "sub": user_id,
        "scope": " ".join(scope_list),
        "client_id": client_id,
        "grant_id": grant_id,
        "iat": now,
        "exp": now + expires_in,
    }
    if account_kind == "INTEGRATION":
        payload["account_kind"] = "INTEGRATION"
    return jwt.encode(payload, settings.AGENT_TOKEN_SECRET, algorithm=JWT_ALGORITHM)


def verify_agent_token(token: str) -> dict:
    """
    Verify signature, audience and expiry; return the claims.

    Raises HTTPException(401) for anything malformed, expired, signed with a
    different key, carrying a different audience, or missing required claims.
    """
    if not token:
        raise _unauthorized("Not authenticated")
    try:
        payload = jwt.decode(
            token,
            settings.AGENT_TOKEN_SECRET,
            algorithms=[JWT_ALGORITHM],
            audience=AGENT_AUDIENCE,
        )
    except JWTError as exc:
        raise _unauthorized("Invalid or expired token") from exc

    if any(not payload.get(claim) for claim in _REQUIRED_CLAIMS):
        raise _unauthorized("Token missing required claims")
    return payload


async def authenticate_agent_token(token: str, db: AsyncSession) -> AgentContext:
    """
    Authenticate ANY valid agent token WITHOUT demanding a specific scope —
    the grant-row re-check (live, non-revoked, token scopes ⊆ grant scopes)
    on every call, shared verbatim with `get_agent_user`.

    Scope enforcement is the caller's job afterwards (the MCP server
    authenticates once per HTTP request with this, then re-checks the
    AgentContext.scopes per tool at call time). Raises HTTPException(401)
    exactly like get_agent_user for anything invalid; NEVER 403s.
    """
    payload = verify_agent_token(token)
    token_scopes = frozenset(str(payload["scope"]).split())

    result = await db.execute(
        select(AgentGrant).where(AgentGrant.id == payload["grant_id"])
    )
    grant = result.scalar_one_or_none()
    if (
        grant is None
        or grant.user_id != payload["sub"]
        or grant.client_id != payload["client_id"]
    ):
        raise _unauthorized("Grant not found")
    if grant.revoked_at is not None:
        raise _unauthorized("Grant revoked")
    if not token_scopes <= grant.scope_set:
        raise _unauthorized("Token scopes exceed grant")

    account_kind = payload.get("account_kind", "PERSONAL")
    if account_kind not in {"PERSONAL", "INTEGRATION"}:
        raise _unauthorized("Invalid account kind")
    if account_kind != "INTEGRATION" and token_scopes & PARTNER_WRITE_SCOPES:
        raise _unauthorized("Write scopes require an integration account")

    if account_kind == "INTEGRATION":
        owner = (
            await db.execute(
                text(
                    'SELECT "accountKind", "disabledAt" FROM users '
                    "WHERE id = :user_id"
                ),
                {"user_id": payload["sub"]},
            )
        ).mappings().first()
        if (
            owner is None
            or owner.get("accountKind") != "INTEGRATION"
            or owner.get("disabledAt") is not None
        ):
            raise _unauthorized("Integration account not available")

    return AgentContext(
        user_id=payload["sub"],
        client_id=payload["client_id"],
        grant_id=payload["grant_id"],
        scopes=token_scopes,
        account_kind=account_kind,
    )


def get_agent_user(required_scope: str):
    """
    Build a FastAPI dependency that authenticates an agent token and requires
    `required_scope`, then checks the grant row on every request.

    Usage: `agent: AgentContext = Depends(get_agent_user(SCOPE_CHAT))`
    """
    if required_scope not in ALL_SCOPES:
        raise ValueError(f"Unknown agent scope: {required_scope}")

    async def _dependency(
        credentials: Optional[HTTPAuthorizationCredentials] = Depends(_bearer_scheme),
        db: AsyncSession = Depends(get_db),
    ) -> AgentContext:
        if credentials is None or not credentials.credentials:
            raise _unauthorized("Not authenticated")

        if required_scope not in frozenset(
            str(verify_agent_token(credentials.credentials)["scope"]).split()
        ):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Token lacks required scope: {required_scope}",
            )

        return await authenticate_agent_token(credentials.credentials, db)

    return _dependency
