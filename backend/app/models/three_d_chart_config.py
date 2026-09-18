"""
SQLAlchemy model for the `three_d_chart_config` table (TASK-012).

Dual-mirrored singleton pricing config for the 3D Celestial Birth Chart
Reader, read server-side by the "three_d_chart" payment kind (TASK-013)
and the access-check endpoint (TASK-014) — unlike AppSettings, which is
Prisma-only. Mirrors the Prisma ThreeDChartConfig model:
  - id            String   @id @default("singleton")
  - priceInRupees Int      @default(499)
  - durationDays  Int      @default(180)
  - updatedAt     DateTime @updatedAt

Table name: "three_d_chart_config"  (@@map("three_d_chart_config") in Prisma)
"""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import DateTime, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class ThreeDChartConfig(Base):
    __tablename__ = "three_d_chart_config"

    id: Mapped[str] = mapped_column(String, primary_key=True, default="singleton")
    price_in_rupees: Mapped[int] = mapped_column(
        "priceInRupees", Integer, nullable=False, default=499
    )
    duration_days: Mapped[int] = mapped_column(
        "durationDays", Integer, nullable=False, default=180
    )
    updated_at: Mapped[datetime] = mapped_column(
        "updatedAt",
        DateTime(timezone=True),
        nullable=False,
        # Prisma's @updatedAt is application-side — the column has no DB
        # default (migration 0009), so the ORM must supply it on INSERT
        # and bump it on every UPDATE (same lesson as CreditPack).
        default=func.now(),
        onupdate=func.now(),
    )
