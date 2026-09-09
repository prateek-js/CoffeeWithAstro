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


class Settings(BaseSettings):
    DATABASE_URL: str = ""
    EPHE_PATH: str = "./ephe"
    ALLOWED_ORIGINS: str = "http://localhost:3000"
    SECRET_KEY: str = _PLACEHOLDER_SECRET

    # Google Gemini AI provider (Task 30). When GEMINI_API_KEY is unset the
    # AI provider falls back to a deterministic canned response so local
    # dev / CI never requires a live key.
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-2.0-flash"
    # Task 46: tier-personalized prediction engine. GEMINI_MODEL remains the
    # free-tier "instant/lite" model; GEMINI_PREMIUM_MODEL is the thinking
    # model used for premium users' prediction reports.
    GEMINI_PREMIUM_MODEL: str = "gemini-2.5-pro"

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
