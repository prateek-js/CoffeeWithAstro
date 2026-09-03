from pydantic_settings import BaseSettings
from pydantic import field_validator
from typing import List


class Settings(BaseSettings):
    DATABASE_URL: str = ""
    EPHE_PATH: str = "./ephe"
    ALLOWED_ORIGINS: str = "http://localhost:3000"
    SECRET_KEY: str = "change-me-in-production"

    # Google Gemini AI provider (Task 30). When GEMINI_API_KEY is unset the
    # AI provider falls back to a deterministic canned response so local
    # dev / CI never requires a live key.
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-2.0-flash"
    # Task 46: tier-personalized prediction engine. GEMINI_MODEL remains the
    # free-tier "instant/lite" model; GEMINI_PREMIUM_MODEL is the thinking
    # model used for premium users' prediction reports.
    GEMINI_PREMIUM_MODEL: str = "gemini-2.5-pro"

    @field_validator("ALLOWED_ORIGINS", mode="before")
    @classmethod
    def parse_allowed_origins(cls, v: str) -> str:
        return v

    def get_allowed_origins_list(self) -> List[str]:
        return [origin.strip() for origin in self.ALLOWED_ORIGINS.split(",") if origin.strip()]

    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"


settings = Settings()
