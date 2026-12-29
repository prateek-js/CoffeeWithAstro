from fastapi import FastAPI, Request
from fastapi.exception_handlers import request_validation_exception_handler
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
import logging

import swisseph as swe
from sqlalchemy import text

from app.config import settings
from app.database import engine
from app.routers.admin import router as admin_router
from app.routers.agent import router as agent_router
from app.routers.ai_chat import router as ai_chat_router
from app.routers.categories import router as categories_router
from app.routers.coffee_reading import router as coffee_reading_router
from app.routers.chart import router as chart_router
from app.routers.condition_types import router as condition_types_router
from app.routers.consultation_packages import router as consultation_packages_router
from app.routers.credit_packs import router as credit_packs_router
from app.routers.daily_brew import router as daily_brew_router
from app.routers.discount_codes import router as discount_codes_router
from app.routers.dream import router as dream_router
from app.routers.jaimini_reading import router as jaimini_reading_router
from app.routers.local_sky import router as local_sky_router
from app.routers.yearly_report import router as yearly_report_router
from app.routers.evaluate import router as evaluate_router
from app.routers.mcp import mount_mcp_into_app, mcp_lifespan
from app.routers.partner import (
    _is_partner_request,
    router as partner_router,
    validation_error_response as partner_validation_error_response,
)
from app.routers.payments import router as payments_router
from app.routers.prediction import router as prediction_router
from app.routers.rules import router as rules_router
from app.routers.subscription import router as subscription_router
from app.routers.subscription_plans import router as subscription_plans_router
from app.routers.synastry import router as synastry_router
from app.routers.three_d_chart import router as three_d_chart_router
from app.routers.transit_timeline import router as transit_timeline_router
from app.routers.transit_snapshot import router as transit_snapshot_router

logger = logging.getLogger(__name__)


async def _check_db_connectivity() -> None:
    """
    Issue a lightweight SELECT 1 against the database to confirm connectivity.

    Logs success or failure without raising — a missing or unreachable database
    must not prevent the service from starting (the service should still serve
    /health and other non-DB routes).
    """
    if engine is None:
        logger.warning(
            "DATABASE_URL is not configured — skipping DB connectivity check. "
            "Endpoints that require DB access will return 500 until DATABASE_URL is set."
        )
        return

    try:
        async with engine.connect() as conn:
            await conn.execute(text("SELECT 1"))
        logger.info("Database connectivity check passed.")
    except Exception as exc:  # pragma: no cover
        logger.warning(
            "Database connectivity check failed: %s — "
            "the service will continue without a DB connection. "
            "Endpoints requiring DB access will fail until the database is reachable.",
            exc,
        )


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: configure Swiss Ephemeris path
    swe.set_ephe_path(settings.EPHE_PATH)
    logger.info(f"Swiss Ephemeris path set to: {settings.EPHE_PATH}")

    # Startup: verify database connectivity (non-fatal)
    await _check_db_connectivity()

    # TASK-053 Phase 4: the MCP transport's per-request tasks spawn from a
    # task group that must be started (and torn down) with the app. A
    # Starlette Mount does NOT forward lifespan to sub-apps, so the
    # session manager runs inside the app's own lifespan here.
    async with mcp_lifespan(app):
        yield

    # Shutdown: close Swiss Ephemeris
    swe.close()
    logger.info("Swiss Ephemeris closed")


def create_app() -> FastAPI:
    app = FastAPI(
        title="Astrology Prediction Engine",
        description="FastAPI microservice for Vedic/KP astrology computation",
        version="0.1.0",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.get_allowed_origins_list(),
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.exception_handler(RequestValidationError)
    async def validation_exception_handler(request: Request, exc: RequestValidationError):
        # Partner Pydantic errors contain the submitted input by default.
        # Preserve the framework response everywhere else.
        if _is_partner_request(request.method, request.url.path):
            return partner_validation_error_response(exc.errors())
        return await request_validation_exception_handler(request, exc)

    @app.get("/health")
    async def health_check():
        return {"status": "ok"}

    # Register routers
    app.include_router(chart_router)
    app.include_router(rules_router)
    app.include_router(condition_types_router)
    app.include_router(categories_router)
    app.include_router(evaluate_router)
    app.include_router(subscription_router)
    app.include_router(admin_router)
    app.include_router(synastry_router)
    app.include_router(daily_brew_router)
    app.include_router(ai_chat_router)
    app.include_router(prediction_router)
    app.include_router(coffee_reading_router)
    app.include_router(dream_router)
    app.include_router(jaimini_reading_router)
    app.include_router(yearly_report_router)
    app.include_router(payments_router)
    app.include_router(subscription_plans_router)
    app.include_router(discount_codes_router)
    app.include_router(credit_packs_router)
    app.include_router(consultation_packages_router)
    app.include_router(three_d_chart_router)
    app.include_router(transit_timeline_router)
    app.include_router(transit_snapshot_router)
    app.include_router(local_sky_router)
    app.include_router(agent_router)
    app.include_router(partner_router)

    # TASK-053 Phase 4: the MCP server at /mcp. The mount is wrapped in the
    # agent-token auth middleware INSIDE mount_mcp_into_app(), so /mcp is
    # never reachable without a valid agent grant. CORS deliberately does
    # not apply to it: MCP clients are not browsers and the auth middleware
    # rejects every token-less request before anything else runs.
    mount_mcp_into_app(app)

    return app


app = create_app()
