"""
SQLAlchemy model for the `subscription_plans` table.

Admin-configurable catalog of subscription plans (monthly/quarterly/yearly).
Read publicly via `GET /subscription/plans` (active only); written by the
backend admin routers.

Mirrors the Prisma SubscriptionPlan model:
  - id             String      @id @default(cuid())  → String PK
  - slug           String      @unique                → "slug"
  - name           String                              → "name"
  - cadence        PlanCadence                         → "cadence" (plain String)
  - durationDays   Int                                 → "durationDays"
  - priceInRupees  Int                                 → "priceInRupees"
  - active         Boolean     @default(true)          → "active"
  - createdAt      DateTime    @default(now())          → "createdAt"
  - updatedAt      DateTime    @updatedAt                → "updatedAt"

Table name: "subscription_plans"  (@@map("subscription_plans") in Prisma)
"""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import Boolean, DateTime, Integer, String, func
from sqlalchemy.dialects.postgresql import ENUM
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base

# Prisma created `cadence` as the Postgres enum "PlanCadence" (migration
# 0006); declare it so INSERTs send the enum type, not VARCHAR.
plan_cadence_enum = ENUM(
    "MONTHLY", "QUARTERLY", "YEARLY", name="PlanCadence", create_type=False
)


class SubscriptionPlan(Base):
    __tablename__ = "subscription_plans"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    slug: Mapped[str] = mapped_column(String, nullable=False, unique=True)
    name: Mapped[str] = mapped_column(String, nullable=False)
    cadence: Mapped[str] = mapped_column(plan_cadence_enum, nullable=False)
    duration_days: Mapped[int] = mapped_column(
        "durationDays", Integer, nullable=False
    )
    price_in_rupees: Mapped[int] = mapped_column(
        "priceInRupees", Integer, nullable=False
    )
    active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(
        "createdAt",
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        "updatedAt",
        DateTime(timezone=True),
        nullable=False,
        # Prisma's @updatedAt is application-side — the column has no DB
        # default (migration 0006), so the ORM must supply it on INSERT
        # and bump it on every UPDATE.
        default=func.now(),
        onupdate=func.now(),
    )
