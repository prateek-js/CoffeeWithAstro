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

from sqlalchemy import DateTime, ForeignKey, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class Subscription(Base):
    __tablename__ = "subscriptions"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    user_id: Mapped[str] = mapped_column(
        "userId",
        String,
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
        index=True,
    )
    tier: Mapped[str] = mapped_column(String, nullable=False, default="FREE")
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
