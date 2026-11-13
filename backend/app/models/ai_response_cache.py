"""
SQLAlchemy model for the `ai_response_cache` table (docs/ai-response-cache-design.md).

Raw text of AI answers keyed by a hash of the request; read and written only
through app/services/ai_cache.py. Prompts are never stored.

Mirrors the Prisma AiResponseCache model:
  - key       String   @id                 (hex sha256)
  - feature   String
  - scope     String                       ("shared" | "user")
  - userId    String?                      FK -> users.id ON DELETE CASCADE
  - model     String
  - response  String
  - createdAt DateTime @default(now())
  - expiresAt DateTime
  - hitCount  Int      @default(0)
  - lastHitAt DateTime?

  @@index([expiresAt]) @@index([feature, createdAt]) @@index([userId])
  @@map("ai_response_cache")
"""

from __future__ import annotations

from datetime import datetime
from typing import Optional

from sqlalchemy import DateTime, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class AiResponseCache(Base):
    __tablename__ = "ai_response_cache"

    key: Mapped[str] = mapped_column(String, primary_key=True)
    feature: Mapped[str] = mapped_column(String, nullable=False)
    scope: Mapped[str] = mapped_column(String, nullable=False)
    # Bare string, NOT ForeignKey("users.id"): `users` is Prisma-owned and has
    # no ORM model, and an ORM-level FK to it breaks flush ordering (see
    # tests/test_model_metadata.py). The migration's real FK enforces the
    # ON DELETE CASCADE in the database.
    user_id: Mapped[Optional[str]] = mapped_column(
        "userId", String, nullable=True, index=True
    )
    model: Mapped[str] = mapped_column(String, nullable=False)
    response: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        "createdAt",
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    expires_at: Mapped[datetime] = mapped_column(
        "expiresAt", DateTime(timezone=True), nullable=False, index=True
    )
    hit_count: Mapped[int] = mapped_column(
        "hitCount", Integer, nullable=False, server_default="0"
    )
    last_hit_at: Mapped[Optional[datetime]] = mapped_column(
        "lastHitAt", DateTime(timezone=True), nullable=True
    )
