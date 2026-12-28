"""Strict public place-search data shapes shared with the later route."""
from __future__ import annotations

import unicodedata
from datetime import datetime, timezone
from numbers import Real
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


class SkyPlaceCandidate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    label: str = Field(min_length=1, max_length=300)
    lat: float = Field(ge=-90, le=90, allow_inf_nan=False)
    lng: float = Field(ge=-180, le=180, allow_inf_nan=False)
    place_kind: Literal["locality", "administrative-area", "other"]

    @field_validator("label", mode="before")
    @classmethod
    def trim_label(cls, value):
        return value.strip() if isinstance(value, str) else value

    @field_validator("lat", "lng", mode="before")
    @classmethod
    def reject_boolean_coordinates(cls, value):
        if isinstance(value, bool):
            raise ValueError("Coordinates must be finite numbers, not booleans.")
        return value


class SkyPlaceSearchRequest(BaseModel):
    """The complete anonymous place-search request; nothing else is accepted."""

    model_config = ConfigDict(extra="forbid")

    query: str = Field(min_length=2, max_length=120)

    @field_validator("query", mode="before")
    @classmethod
    def normalize_query(cls, value):
        if not isinstance(value, str):
            raise ValueError("Place query must be text.")
        try:
            normalized = " ".join(
                unicodedata.normalize("NFKC", value).split()
            ).casefold()
            normalized.encode("utf-8")
        except UnicodeError:
            raise ValueError("Place query must contain valid Unicode.") from None
        return normalized


class SkyPlaceSearchResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    candidates: list[SkyPlaceCandidate] = Field(max_length=5)


class OverheadRequest(BaseModel):
    """The complete anonymous overhead request; no implicit local time."""

    model_config = ConfigDict(extra="forbid")

    as_of: datetime
    latitude: float = Field(ge=-90, le=90, allow_inf_nan=False)
    longitude: float = Field(ge=-180, le=180, allow_inf_nan=False)

    @field_validator("as_of", mode="before")
    @classmethod
    def require_iso_timestamp_text(cls, value):
        if not isinstance(value, str):
            raise ValueError("Instant must be an ISO timestamp string.")
        return value

    @field_validator("as_of")
    @classmethod
    def normalize_supported_utc_instant(cls, value: datetime) -> datetime:
        if value.tzinfo is None or value.utcoffset() is None:
            raise ValueError("Instant requires an explicit UTC offset.")
        normalized = value.astimezone(timezone.utc)
        if not 2000 <= normalized.year <= 2100:
            raise ValueError("Instant must normalize to a UTC year from 2000 through 2100.")
        return normalized

    @field_validator("latitude", "longitude", mode="before")
    @classmethod
    def require_finite_number_coordinates(cls, value):
        if isinstance(value, bool) or not isinstance(value, Real):
            raise ValueError("Coordinates must be finite numbers, not text or booleans.")
        return value


class OverheadBody(BaseModel):
    model_config = ConfigDict(extra="forbid")

    body: str
    true_altitude_deg: float = Field(allow_inf_nan=False)
    azimuth_deg: float = Field(ge=0, lt=360, allow_inf_nan=False)
    above_horizon: bool


class OverheadResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    as_of: datetime
    time_zone_name: str | None
    time_display_basis: Literal["selected-place", "utc-fallback"]
    altitude_model: Literal["geometric-sea-level"]
    bodies: list[OverheadBody] = Field(min_length=7, max_length=7)
