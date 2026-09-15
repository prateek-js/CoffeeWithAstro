"""
SQLAlchemy model for the `credit_packs` table (Task G).

Admin-configurable catalog of purchasable token packs. Read publicly via
`GET /subscription/credit-packs` (active only); written by the admin
routers. Mirrors the Prisma CreditPack model:
  - id             String  (the payment reference_id — legacy hardcoded
                            catalog ids were seeded as PKs by migration 0008)
  - label          String
  - credits        Int     (base token amount)
  - bonus          Int     (bonus tokens granted on top of `credits`)
  - priceInRupees  Int
  - active         Boolean @default(true)
  - createdAt      DateTime @default(now())
  - updatedAt      DateTime @updatedAt

Table name: "credit_packs"  (@@map("credit_packs") in Prisma)
"""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import Boolean, DateTime, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class CreditPack(Base):
    __tablename__ = "credit_packs"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    label: Mapped[str] = mapped_column(String, nullable=False)
    credits: Mapped[int] = mapped_column(Integer, nullable=False)
    bonus: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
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
        # default (migration 0008), so the ORM must supply it on INSERT
        # and bump it on every UPDATE (the Task D lesson).
        default=func.now(),
        onupdate=func.now(),
    )
