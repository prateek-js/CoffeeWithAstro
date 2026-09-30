"""
SQLAlchemy model for the `transit_timeline_config` table (TASK-035).

Dual-mirrored singleton pricing config for the premium timeline-based
transit chart, read server-side by the "transit_timeline" payment kind
and the access-check endpoint — a deliberate clone of
ThreeDChartConfig (TASK-012), not a shared pricing framework. Mirrors
the Prisma TransitTimelineConfig model:
  - id            String   @id @default("singleton")
  - priceInRupees Int      @default(299)
  - durationDays  Int      @default(180)
  - updatedAt     DateTime @updatedAt

Table name: "transit_timeline_config"  (@@map("transit_timeline_config") in Prisma)
"""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import DateTime, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class TransitTimelineConfig(Base):
    __tablename__ = "transit_timeline_config"

    id: Mapped[str] = mapped_column(String, primary_key=True, default="singleton")
    price_in_rupees: Mapped[int] = mapped_column(
        "priceInRupees", Integer, nullable=False, default=299
    )
    duration_days: Mapped[int] = mapped_column(
        "durationDays", Integer, nullable=False, default=180
    )
    updated_at: Mapped[datetime] = mapped_column(
        "updatedAt",
        DateTime(timezone=True),
        nullable=False,
        # Prisma's @updatedAt is application-side — the column has no DB
        # default (migration 0010), so the ORM must supply it on INSERT
        # and bump it on every UPDATE (same lesson as CreditPack).
        default=func.now(),
        onupdate=func.now(),
    )
