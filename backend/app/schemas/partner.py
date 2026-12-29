"""Validated external contracts for integration-owned chart ingestion."""
from __future__ import annotations

from datetime import date, datetime, timezone
import re
from typing import Annotated, Literal

from pydantic import BaseModel, BeforeValidator, ConfigDict, Field, field_validator, model_validator


CONSENT_PURPOSES = (
    "chart_generation",
    "gemini_question_interpretation",
    "explicitly_approved_export",
)
PARTNER_CONSENT_POLICY_VERSION = "2026-12-29"

_CLIENT_SUBMISSION_KEY = re.compile(r"[A-Za-z0-9._:-]+")
_BIRTH_DATE = re.compile(r"\d{4}-\d{2}-\d{2}")
_BIRTH_TIME = re.compile(r"(?:[01][0-9]|2[0-3]):[0-5][0-9]")


def _strict_date(value: object) -> date:
    if not isinstance(value, str) or not _BIRTH_DATE.fullmatch(value):
        raise ValueError("date_of_birth must be a real YYYY-MM-DD date")
    try:
        return date.fromisoformat(value)
    except ValueError as exc:
        raise ValueError("date_of_birth must be a real YYYY-MM-DD date") from exc


def _strict_time(value: object) -> str:
    if not isinstance(value, str) or not _BIRTH_TIME.fullmatch(value):
        raise ValueError("time_of_birth must be strict 24-hour HH:MM")
    return value


def _literal_attestation(value: object) -> bool:
    if value is not True:
        raise ValueError("subject_consent_attested must be literal true")
    return True


def _submission_key(value: object) -> str:
    if not isinstance(value, str) or not 16 <= len(value) <= 128:
        raise ValueError("client_submission_key must be 16-128 allow-listed ASCII characters")
    if not _CLIENT_SUBMISSION_KEY.fullmatch(value):
        raise ValueError("client_submission_key must be 16-128 allow-listed ASCII characters")
    return value


BirthDate = Annotated[date, BeforeValidator(_strict_date)]
BirthTime = Annotated[str, BeforeValidator(_strict_time)]
ClientSubmissionKey = Annotated[str, BeforeValidator(_submission_key)]
ConsentPurpose = Literal[
    "chart_generation",
    "gemini_question_interpretation",
    "explicitly_approved_export",
]


class PartnerContract(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, str_strip_whitespace=True)


class PartnerBirthDetails(PartnerContract):
    name: str = Field(min_length=1, max_length=120)
    date_of_birth: BirthDate
    time_of_birth: BirthTime
    place_of_birth: str = Field(min_length=2, max_length=300)
    latitude: float | None = Field(default=None, ge=-90, le=90, allow_inf_nan=False)
    longitude: float | None = Field(default=None, ge=-180, le=180, allow_inf_nan=False)

    @field_validator("latitude", "longitude", mode="before")
    @classmethod
    def reject_explicit_null_coordinate(cls, value: object) -> object:
        if value is None:
            raise ValueError("coordinates must be finite JSON numbers when supplied")
        return value

    @field_validator("date_of_birth")
    @classmethod
    def validate_supported_utc_date(cls, value: date) -> date:
        if value < date(1800, 1, 1):
            raise ValueError("date_of_birth must be on or after 1800-01-01")
        if value > datetime.now(timezone.utc).date():
            raise ValueError("date_of_birth must not be after the current UTC date")
        return value

    @model_validator(mode="after")
    def validate_coordinate_pair(self) -> "PartnerBirthDetails":
        if (self.latitude is None) != (self.longitude is None):
            raise ValueError("latitude and longitude must be supplied together")
        return self


class PartnerConsent(PartnerContract):
    subject_consent_attested: Annotated[Literal[True], BeforeValidator(_literal_attestation)]
    purposes: list[ConsentPurpose]
    policy_version: Literal["2026-12-29"]

    @field_validator("purposes")
    @classmethod
    def validate_exact_purposes(cls, value: list[ConsentPurpose]) -> list[ConsentPurpose]:
        if len(value) != len(CONSENT_PURPOSES) or set(value) != set(CONSENT_PURPOSES):
            raise ValueError("purposes must contain exactly the three required purposes")
        return list(CONSENT_PURPOSES)


class PartnerChartCreateRequest(PartnerContract):
    client_submission_key: ClientSubmissionKey
    birth_details: PartnerBirthDetails
    questions: list[Annotated[str, Field(min_length=1, max_length=4000)]] = Field(
        default_factory=list, max_length=20
    )
    consent: PartnerConsent


class PartnerQuestionCreateRequest(PartnerContract):
    client_submission_key: ClientSubmissionKey
    question: str = Field(min_length=1, max_length=4000)


class PartnerChartResponse(PartnerContract):
    chart_ref: str
    status: Literal["READY"]
    created_at: datetime
    question_refs: list[str]
    idempotent_replay: bool


class PartnerQuestionResponse(PartnerContract):
    chart_ref: str
    question_ref: str
    status: Literal["RECEIVED"]
    created_at: datetime
    idempotent_replay: bool
