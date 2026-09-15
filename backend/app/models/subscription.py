"""
SQLAlchemy model for the `subscriptions` table.

Mirrors the Prisma Subscription model:
  - id                String           @id @default(cuid())  → String PK
  - userId            String           @unique                → "userId" (unique FK)
  - tier              SubscriptionTier @default(FREE)          → "tier" (mapped as plain String)
  - tokenBalance      Int              @default(0)             → "tokenBalance"
  - freeQuestionsUsed Int              @default(0)             → "freeQuestionsUsed"
  - startedAt         DateTime         @default(now())         → "startedAt"
  - expiresAt         DateTime?                                → "expiresAt"

Table name: "subscriptions"  (@@map("subscriptions") in Prisma)
"""

from __future__ import annotations

from datetime import datetime
from typing import Optional

from sqlalchemy import DateTime, Integer, String, func
from sqlalchemy.dialects.postgresql import ENUM
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base

# Prisma created `tier` as the Postgres enum "SubscriptionTier"
# (migration 0002); declare it so INSERT/UPDATE send the enum type, not
# VARCHAR.
subscription_tier_enum = ENUM(
    "FREE", "PREMIUM", name="SubscriptionTier", create_type=False
)


class Subscription(Base):
    __tablename__ = "subscriptions"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    # Plain String, no ORM-level ForeignKey: `users` has no SQLAlchemy
    # model (Prisma-owned), and a declared FK must resolve its target at
    # flush time to sort inserts — which raised NoReferencedTableError on
    # insert paths. The real FK constraint lives in the database (created
    # by the Prisma migrations).
    user_id: Mapped[str] = mapped_column(
        "userId", String, nullable=False, unique=True, index=True
    )
    tier: Mapped[str] = mapped_column(
        subscription_tier_enum, nullable=False, default="FREE"
    )
    token_balance: Mapped[int] = mapped_column(
        "tokenBalance", Integer, nullable=False, default=0
    )
    free_questions_used: Mapped[int] = mapped_column(
        "freeQuestionsUsed", Integer, nullable=False, default=0
    )
    started_at: Mapped[datetime] = mapped_column(
        "startedAt",
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    expires_at: Mapped[Optional[datetime]] = mapped_column(
        "expiresAt", DateTime(timezone=True), nullable=True
    )
