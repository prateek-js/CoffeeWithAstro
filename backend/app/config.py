import base64
import binascii

from pydantic import ConfigDict, field_validator, ValidationInfo
from pydantic_settings import BaseSettings
from typing import List

# Sentinel default for SECRET_KEY. When DATABASE_URL is also unset (local
# dev / CI with no database), the placeholder is allowed so tests can mint
# tokens without env setup; once a deployment context is detected (a
# database is configured), the placeholder is rejected at startup — a
# misnamed/unset Railway env var must fail the boot, not silently verify
# JWTs against a public string.
_PLACEHOLDER_SECRET = "change-me-in-production"

# Sentinel default for CHART_PAYLOAD_KEY: unlike _PLACEHOLDER_SECRET, this one
# must decode as valid base64 to exactly 32 bytes, so encryption "just works"
# locally (no env setup required) the same way the placeholder above lets
# JWTs sign/verify locally — it decodes to b"CHANGE-ME-IN-PRODUCTION-32BYTES!".
# Rejected in real deployments by the validator below, same as SECRET_KEY.
_PLACEHOLDER_CHART_KEY = "Q0hBTkdFLU1FLUlOLVBST0RVQ1RJT04tMzJCWVRFUyE="

# Sentinel default for AGENT_TOKEN_SECRET (TASK-053). Deliberately a different
# string from _PLACEHOLDER_SECRET so that, even in dev/test, an agent token and
# a web/mobile token are never signed with the same key. Rejected in real
# deployments (DATABASE_URL set), exactly like SECRET_KEY.
_PLACEHOLDER_AGENT_SECRET = "change-me-agent-token-secret-dev-only"
# Local-only HMAC key. Production must provide an independent secret so
# fingerprints never fall back to a public or credential-signing key.
_PLACEHOLDER_PARTNER_IDEMPOTENCY_SECRET = "change-me-partner-idempotency-dev-only"


class Settings(BaseSettings):
    DATABASE_URL: str = ""
    # Number of deployment-verified reverse proxies permitted to append
    # X-Forwarded-For. Zero ignores the header and uses the direct peer.
    PUBLIC_SKY_TRUSTED_PROXY_HOPS: int = 0
    EPHE_PATH: str = "./ephe"
    ALLOWED_ORIGINS: str = "http://localhost:3000"
    SECRET_KEY: str = _PLACEHOLDER_SECRET

    # HS256 key for third-party agent tokens (TASK-053, aud="cwa-agent").
    # Separate from SECRET_KEY on purpose: a leaked/guessed agent key must not
    # let anyone mint full web/mobile tokens, and a web/mobile token must never
    # verify as an agent token. See backend/app/agent_auth.py. Must be declared
    # after SECRET_KEY/DATABASE_URL (validators read earlier fields).
    AGENT_TOKEN_SECRET: str = _PLACEHOLDER_AGENT_SECRET

    # HMAC key for canonical partner idempotency fingerprints. It is separate
    # from token-signing and payload-encryption credentials by design.
    PARTNER_IDEMPOTENCY_HMAC_SECRET: str = _PLACEHOLDER_PARTNER_IDEMPOTENCY_SECRET

    # Public base URL of the web frontend (TASK-053). The MCP server's 401
    # challenge points clients at the frontend's RFC 9728 protected-resource
    # metadata document:
    #   {PUBLIC_FRONTEND_BASE_URL}/.well-known/oauth-protected-resource
    # (see frontend/app/.well-known/oauth-protected-resource/route.ts). The
    # authorization server (OAuth 2.1 + consent) lives in the Next.js app, so
    # MCP clients discover where to sign in from the frontend, not from this
    # backend. Env-overridable per deployment; dev default is the local web app.
    PUBLIC_FRONTEND_BASE_URL: str = "http://localhost:3000"

    # AES-256-GCM key (base64, 32 raw bytes) for encrypting chart payloads
    # sent to web/mobile clients, so the response isn't plaintext-readable
    # via DevTools' Network tab or a mobile network proxy. Deliberately a
    # separate secret from SECRET_KEY (JWT signing) — see
    # backend/app/services/payload_crypto.py.
    CHART_PAYLOAD_KEY: str = _PLACEHOLDER_CHART_KEY

    # Google Gemini AI provider (Task 30). When GEMINI_API_KEY is unset the
    # AI provider falls back to a deterministic canned response so local
    # dev / CI never requires a live key.
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-3.5-flash-lite"
    # Task 46: tier-personalized prediction engine. GEMINI_MODEL remains the
    # free-tier "instant/lite" model; GEMINI_PREMIUM_MODEL is the thinking
    # model used for premium users' prediction reports.
    GEMINI_PREMIUM_MODEL: str = "gemini-3.1-pro-preview"

    @field_validator("PUBLIC_SKY_TRUSTED_PROXY_HOPS")
    @classmethod
    def validate_public_sky_proxy_hops(cls, v: int) -> int:
        if not 0 <= v <= 5:
            raise ValueError("PUBLIC_SKY_TRUSTED_PROXY_HOPS must be between 0 and 5.")
        return v

    @field_validator("SECRET_KEY")
    @classmethod
    def reject_placeholder_in_deployments(cls, v: str, info: ValidationInfo) -> str:
        # DATABASE_URL is the deployment marker: it is always set on Railway
        # (fail the boot on a placeholder secret there) and always unset in
        # local dev / CI, where tests mint tokens without env setup.
        is_deployment = bool(info.data.get("DATABASE_URL"))
        if is_deployment and (not v or v == _PLACEHOLDER_SECRET):
            raise ValueError(
                "SECRET_KEY is unset or still the placeholder "
                f'("{_PLACEHOLDER_SECRET}") while DATABASE_URL is configured. '
                "Refusing to boot: JWTs would be verifiable by anyone who "
                "knows the default. Set SECRET_KEY to a long random value "
                "matching the frontend's AUTH_SECRET."
            )
        return v

    @field_validator("AGENT_TOKEN_SECRET")
    @classmethod
    def reject_bad_agent_secret_in_deployments(
        cls, v: str, info: ValidationInfo
    ) -> str:
        # Never falls back to SECRET_KEY: in a deployment (DATABASE_URL set) it
        # must be explicitly configured and must differ from SECRET_KEY.
        is_deployment = bool(info.data.get("DATABASE_URL"))
        if is_deployment:
            if not v or v == _PLACEHOLDER_AGENT_SECRET:
                raise ValueError(
                    "AGENT_TOKEN_SECRET is unset or still the placeholder "
                    f'("{_PLACEHOLDER_AGENT_SECRET}") while DATABASE_URL is '
                    "configured. Refusing to boot: agent tokens would be "
                    "verifiable by anyone who knows the default. Set it to a "
                    "long random value distinct from SECRET_KEY."
                )
            if v == info.data.get("SECRET_KEY"):
                raise ValueError(
                    "AGENT_TOKEN_SECRET must differ from SECRET_KEY: agent "
                    "tokens need their own signing key."
                )
        return v

    @field_validator("PARTNER_IDEMPOTENCY_HMAC_SECRET")
    @classmethod
    def reject_bad_partner_idempotency_secret_in_deployments(
        cls, v: str, info: ValidationInfo
    ) -> str:
        if info.data.get("DATABASE_URL") and (
            not v or v == _PLACEHOLDER_PARTNER_IDEMPOTENCY_SECRET
        ):
            raise ValueError(
                "PARTNER_IDEMPOTENCY_HMAC_SECRET is unset or still the "
                "placeholder while DATABASE_URL is configured. Refusing to "
                "boot with an insecure public fallback."
            )
        return v

    @field_validator("CHART_PAYLOAD_KEY")
    @classmethod
    def reject_placeholder_chart_key_in_deployments(
        cls, v: str, info: ValidationInfo
    ) -> str:
        is_deployment = bool(info.data.get("DATABASE_URL"))
        if is_deployment:
            if not v or v == _PLACEHOLDER_CHART_KEY:
                raise ValueError(
                    "CHART_PAYLOAD_KEY is unset or still the placeholder "
                    f'("{_PLACEHOLDER_CHART_KEY}") while DATABASE_URL is '
                    "configured. Refusing to boot: chart payloads would be "
                    "encrypted with a public string. Generate one with: "
                    'python -c "import secrets,base64;print(base64.b64encode('
                    'secrets.token_bytes(32)).decode())" and set it to match '
                    "the frontend's NEXT_PUBLIC_CHART_PAYLOAD_KEY."
                )
            try:
                key_bytes = base64.b64decode(v, validate=True)
            except (binascii.Error, ValueError) as exc:
                raise ValueError(
                    "CHART_PAYLOAD_KEY is not valid base64."
                ) from exc
            if len(key_bytes) != 32:
                raise ValueError(
                    "CHART_PAYLOAD_KEY must decode to exactly 32 bytes, got "
                    f"{len(key_bytes)}."
                )
            partner_secret = info.data.get("PARTNER_IDEMPOTENCY_HMAC_SECRET")
            reused_fields = [
                name
                for name, other_secret in (
                    ("SECRET_KEY", info.data.get("SECRET_KEY")),
                    ("AGENT_TOKEN_SECRET", info.data.get("AGENT_TOKEN_SECRET")),
                    ("CHART_PAYLOAD_KEY", v),
                )
                if partner_secret == other_secret
            ]
            if reused_fields:
                raise ValueError(
                    "PARTNER_IDEMPOTENCY_HMAC_SECRET must differ from "
                    + ", ".join(reused_fields)
                )
        return v

    @field_validator("ALLOWED_ORIGINS", mode="before")
    @classmethod
    def parse_allowed_origins(cls, v: str) -> str:
        return v

    def get_allowed_origins_list(self) -> List[str]:
        origins = [origin.strip() for origin in self.ALLOWED_ORIGINS.split(",") if origin.strip()]
        if "*" in origins:
            raise ValueError(
                'ALLOWED_ORIGINS="*" is rejected: the app runs CORSMiddleware '
                "with allow_credentials=True, and wildcard origins combined "
                "with credentials is unsafe. List explicit origins instead."
            )
        return origins

    model_config = ConfigDict(env_file=".env", env_file_encoding="utf-8")


settings = Settings()
