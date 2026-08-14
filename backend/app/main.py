from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
import logging

import swisseph as swe

from app.config import settings

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: configure Swiss Ephemeris path
    swe.set_ephe_path(settings.EPHE_PATH)
    logger.info(f"Swiss Ephemeris path set to: {settings.EPHE_PATH}")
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

    @app.get("/health")
    async def health_check():
        return {"status": "ok"}

    return app


app = create_app()
