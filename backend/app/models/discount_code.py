"""
SQLAlchemy model for the `discount_codes` table.

Admin-configurable, universal (kind-agnostic) discount codes applied at
`payments.initiate_payment` time. `max_redemptions` is nullable (= no cap);
`redeemed_count` increments only when the associated payment resolves to
SUCCEEDED (see `backend/app/services/discount_service.redeem`).

Mirrors the Prisma DiscountCode model:
  - id             String       @id @default(cuid())  → String PK
  - code           String       @unique                → "code"
  - discountType   DiscountType                        → "discountType" (plain String)
  - discountValue  Int                                  → "discountValue"
  - maxRedemptions Int?                                 → "maxRedemptions"
  - redeemedCount  Int          @default(0)             → "redeemedCount"
  - active         Boolean      @default(true)          → "active"
  - expiresAt      DateTime?                            → "expiresAt"
  - createdAt      DateTime     @default(now())         → "createdAt"
  - updatedAt      DateTime     @updatedAt               → "updatedAt"

Table name: "discount_codes"  (@@map("discount_codes") in Prisma)
"""

from __future__ import annotations

from datetime import datetime
from typing import Optional

from sqlalchemy import Boolean, DateTime, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class DiscountCode(Base):
    __tablename__ = "discount_codes"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    code: Mapped[str] = mapped_column(String, nullable=False, unique=True)
    discount_type: Mapped[str] = mapped_column(
        "discountType", String, nullable=False
    )
    discount_value: Mapped[int] = mapped_column(
        "discountValue", Integer, nullable=False
    )
    max_redemptions: Mapped[Optional[int]] = mapped_column(
        "maxRedemptions", Integer, nullable=True
    )
    redeemed_count: Mapped[int] = mapped_column(
        "redeemedCount", Integer, nullable=False, default=0
    )
    active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    expires_at: Mapped[Optional[datetime]] = mapped_column(
        "expiresAt", DateTime(timezone=True), nullable=True
    )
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
