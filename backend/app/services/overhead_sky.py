"""Build the timezone-labelled response from the verified horizontal engine."""
from __future__ import annotations

from datetime import datetime, timezone

from app.astro.local_sky import compute_overhead
from app.schemas.local_sky import OverheadBody, OverheadResponse
from app.services.local_sky_timezone import resolve_timezone


def build_overhead_response(
    timestamp: datetime, latitude: float, longitude: float
) -> OverheadResponse:
    """Return seven physical rows; timezone absence never changes geometry."""
    positions = compute_overhead(timestamp, latitude, longitude)
    normalized = timestamp.astimezone(timezone.utc)
    zone_name = resolve_timezone(latitude, longitude)
    return OverheadResponse(
        as_of=normalized,
        time_zone_name=zone_name,
        time_display_basis=(
            "selected-place" if zone_name is not None else "utc-fallback"
        ),
        altitude_model="geometric-sea-level",
        bodies=[
            OverheadBody(
                body=position.body,
                true_altitude_deg=position.true_altitude_deg,
                azimuth_deg=position.azimuth_deg,
                above_horizon=position.above_horizon,
            )
            for position in positions
        ],
    )
