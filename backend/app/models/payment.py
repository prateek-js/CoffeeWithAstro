"""
SQLAlchemy model for the `payments` table (payment gateway simulation).

A generic, kind-agnostic payment record — not tied to credit packs or
subscription plans specifically, so the same table backs every checkout
flow (`kind` distinguishes them; see `app.services.payment_service`).

Mirrors the Prisma Payment model:
  - id                String        @id                          → String PK
  - userId            String                                      → "userId" (FK)
  - kind              String                                      → "kind"
  - referenceId       String                                      → "referenceId"
  - amountInRupees     Int                                        → "amountInRupees"
  - status            PaymentStatus @default(PENDING)             → "status" (plain String)
  - provider          String        @default("simulated")         → "provider"
  - simulatedOutcome  String        @default("succeed")           → "simulatedOutcome"
  - resolvesAt        DateTime                                    → "resolvesAt"
  - createdAt         DateTime      @default(now())               → "createdAt"
  - completedAt       DateTime?                                   → "completedAt"
  - discountCodeId    String?                                     → "discountCodeId" (FK)

Table name: "payments"  (@@map("payments") in Prisma)
"""

from __future__ import annotations

from datetime import datetime
from typing import Optional

from sqlalchemy import DateTime, ForeignKey, Integer, String, func
from sqlalchemy.dialects.postgresql import ENUM
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base

# Prisma created `status` as the Postgres enum "PaymentStatus" (migration
# 0005); a plain-String insert sends VARCHAR and asyncpg rejects the
# mismatch, so the column type must be declared explicitly.
payment_status_enum = ENUM(
    "PENDING", "SUCCEEDED", "FAILED", name="PaymentStatus", create_type=False
)


class Payment(Base):
    __tablename__ = "payments"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    # Plain String, no ORM-level ForeignKey: `users` has no SQLAlchemy
    # model (Prisma-owned), and a declared FK must resolve its target at
    # flush time to sort inserts — which raised NoReferencedTableError on
    # every initiate. The real FK constraint lives in the database
    # (created by Prisma migration 0005).
    user_id: Mapped[str] = mapped_column("userId", String, nullable=False, index=True)
    kind: Mapped[str] = mapped_column(String, nullable=False)
    reference_id: Mapped[str] = mapped_column("referenceId", String, nullable=False)
    amount_in_rupees: Mapped[int] = mapped_column(
        "amountInRupees", Integer, nullable=False
    )
    status: Mapped[str] = mapped_column(
        payment_status_enum, nullable=False, default="PENDING"
    )
    provider: Mapped[str] = mapped_column(String, nullable=False, default="simulated")
    simulated_outcome: Mapped[str] = mapped_column(
        "simulatedOutcome", String, nullable=False, default="succeed"
    )
    resolves_at: Mapped[datetime] = mapped_column(
        "resolvesAt", DateTime(timezone=True), nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        "createdAt",
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    completed_at: Mapped[Optional[datetime]] = mapped_column(
        "completedAt", DateTime(timezone=True), nullable=True
    )
    discount_code_id: Mapped[Optional[str]] = mapped_column(
        "discountCodeId",
        String,
        ForeignKey("discount_codes.id", ondelete="SET NULL"),
        nullable=True,
    )
