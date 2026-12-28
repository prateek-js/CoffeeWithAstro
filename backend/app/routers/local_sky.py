"""Anonymous, bounded public local-sky endpoints."""
from __future__ import annotations

from collections.abc import AsyncGenerator, Callable
from contextlib import asynccontextmanager

from fastapi import APIRouter, Depends, Request
from fastapi.responses import JSONResponse
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.schemas.local_sky import (
    OverheadRequest,
    OverheadResponse,
    SkyPlaceSearchRequest,
    SkyPlaceSearchResponse,
)
from app.services import local_sky_places as place_service
from app.services import local_sky_public as public_service
from app.services import overhead_sky as overhead_service
from app.services.local_sky_places import PlaceProviderUnavailable
from app.services.local_sky_public import (
    PublicSkyBusy,
    PublicSkyRateLimited,
    PublicSkyStorageUnavailable,
)

router = APIRouter(prefix="/sky", tags=["local-sky"])


def _get_db_factory() -> Callable[[], AsyncGenerator[AsyncSession, None]]:
    """Return, but never eagerly iterate, the existing session dependency."""
    return get_db


@asynccontextmanager
async def _lazy_db_session(db_factory):
    try:
        generator = db_factory()
        db = await generator.__anext__()
    except StopAsyncIteration:
        raise PublicSkyStorageUnavailable() from None
    except (RuntimeError, SQLAlchemyError, OSError):
        raise PublicSkyStorageUnavailable() from None
    try:
        yield db
    finally:
        try:
            await generator.aclose()
        except (RuntimeError, SQLAlchemyError, OSError):
            raise PublicSkyStorageUnavailable() from None


def _safe_error(
    status_code: int, error: str, retry_after_seconds: int | None = None
) -> JSONResponse:
    headers = (
        {"Retry-After": str(retry_after_seconds)}
        if retry_after_seconds is not None
        else None
    )
    return JSONResponse(
        status_code=status_code, content={"error": error}, headers=headers
    )


@router.post("/places/search", response_model=SkyPlaceSearchResponse)
async def search_public_place_candidates(
    http_request: Request, db_factory=Depends(_get_db_factory)
):
    """Search public places without auth, caller provider options or raw errors."""
    try:
        payload = await http_request.json()
        request = SkyPlaceSearchRequest.model_validate(payload)
    except (ValueError, UnicodeDecodeError):
        return _safe_error(422, "invalid_place_search_request")

    try:
        async with _lazy_db_session(db_factory) as db:
            await public_service.consume_public_sky_quota(db, http_request, "places")
            return await place_service.search_public_places(db, request.query)
    except PublicSkyRateLimited as exc:
        return _safe_error(
            429, "public_sky_rate_limited", exc.retry_after_seconds
        )
    except PublicSkyBusy as exc:
        return _safe_error(429, "provider_busy", exc.retry_after_seconds)
    except PlaceProviderUnavailable:
        return _safe_error(502, "place_provider_unavailable")
    except PublicSkyStorageUnavailable:
        return _safe_error(503, "place_lookup_unavailable")


@router.post("/overhead", response_model=OverheadResponse)
async def get_public_sky_overhead(
    http_request: Request, db_factory=Depends(_get_db_factory)
):
    """Return physical geometry only after bounded parsing and quota admission."""
    try:
        payload = await http_request.json()
        request = OverheadRequest.model_validate(payload)
    except (ValueError, UnicodeDecodeError):
        return _safe_error(422, "invalid_overhead_request")

    try:
        async with _lazy_db_session(db_factory) as db:
            await public_service.consume_public_sky_quota(
                db, http_request, "overhead"
            )
            try:
                return overhead_service.build_overhead_response(
                    request.as_of, request.latitude, request.longitude
                )
            except Exception:
                # Deliberately no payload logging: resolver/calculator messages
                # may contain sensitive observer or provider details.
                return _safe_error(500, "overhead_calculation_failed")
    except PublicSkyRateLimited as exc:
        return _safe_error(
            429, "public_sky_rate_limited", exc.retry_after_seconds
        )
    except PublicSkyBusy as exc:
        return _safe_error(429, "provider_busy", exc.retry_after_seconds)
    except PublicSkyStorageUnavailable:
        return _safe_error(503, "overhead_storage_unavailable")
