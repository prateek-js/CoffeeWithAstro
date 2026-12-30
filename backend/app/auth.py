"""
JWT verification for tokens issued by Auth.js v5 (frontend).

Auth.js v5's *default* JWT strategy issues an encrypted JWE
(A256CBC-HS512) whose encryption key is derived from `AUTH_SECRET` via a
project-specific HKDF construction tied to the session cookie name. That
format is not intended for third-party verification and would require
replicating Auth.js's internal key-derivation logic (and would break
whenever the cookie name changes, e.g. dev http vs. prod https prefixes).

Per requirements.md #33 ("the same backend JWT validation (shared
AUTH_SECRET) applies" — also used by the future Expo mobile app) and the
plan's stated approach for this task ("verifies the token using the shared
AUTH_SECRET (HMAC-SHA256)"), the frontend's `auth.config.ts` overrides
Auth.js's `jwt.encode`/`jwt.decode` to issue a plain HMAC-SHA256-signed JWS
instead, directly signed with `AUTH_SECRET` (== `SECRET_KEY` here). This
module verifies that JWS.

The verified payload carries the same claims Auth.js's `jwt()` callback
puts on the token: `sub` (user id) and `role` ("USER" | "ADMIN").
"""
from __future__ import annotations

from typing import Optional

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt
from pydantic import BaseModel

from app.config import settings

# auto_error=False so a missing Authorization header falls through to our
# own 401 below, instead of FastAPI/Starlette's HTTPBearer default of 403.
_bearer_scheme = HTTPBearer(auto_error=False)

JWT_ALGORITHM = "HS256"


ADMIN_ROLE = "ADMIN"


class UserContext(BaseModel):
    """Authenticated user identity extracted from a verified JWT."""

    user_id: str
    role: str

    # Optional managed-operator claims. Ordinary Google and mobile tokens
    # omit both and preserve the established role-based dependency behavior.
    account_kind: Optional[str] = None
    credentials_version: Optional[int] = None

    @property
    def is_admin(self) -> bool:
        return self.role == ADMIN_ROLE


def _unauthorized(detail: str) -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail=detail,
        headers={"WWW-Authenticate": "Bearer"},
    )


def decode_token(token: str) -> dict:
    """
    Verify and decode a JWT signed with the shared secret (HMAC-SHA256).

    Raises HTTPException(401) if the token is missing, malformed, expired,
    or has an invalid signature (including a secret mismatch between the
    frontend and this service).
    """
    if not token:
        raise _unauthorized("Not authenticated")

    try:
        payload = jwt.decode(
            token,
            settings.SECRET_KEY,
            algorithms=[JWT_ALGORITHM],
        )
    except JWTError as exc:
        raise _unauthorized("Invalid or expired token") from exc

    return payload


async def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(_bearer_scheme),
) -> UserContext:
    """
    FastAPI dependency that verifies the `Authorization: Bearer <token>`
    header and returns the authenticated user's id and role.

    Raises HTTPException(401) when the header is absent, the token is
    invalid/expired, or the token is missing required claims.
    """
    if credentials is None or not credentials.credentials:
        raise _unauthorized("Not authenticated")

    payload = decode_token(credentials.credentials)

    user_id = payload.get("sub")
    role = payload.get("role")
    if not user_id or not role:
        raise _unauthorized("Token missing required claims")

    return UserContext(
        user_id=user_id,
        role=role,
        account_kind=payload.get("account_kind"),
        credentials_version=payload.get("credentials_version"),
    )
