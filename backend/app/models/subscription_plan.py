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
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class SubscriptionPlan(Base):
    __tablename__ = "subscription_plans"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    slug: Mapped[str] = mapped_column(String, nullable=False, unique=True)
    name: Mapped[str] = mapped_column(String, nullable=False)
    cadence: Mapped[str] = mapped_column(String, nullable=False)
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
        server_default=func.now(),
        nullable=False,
    )
