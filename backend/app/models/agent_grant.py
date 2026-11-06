"""
SQLAlchemy model for the `agent_grants` table (TASK-053, Phase 1).

One row per (user, third-party agent client) authorisation. Agent tokens
(see app/agent_auth.py) carry a `grant_id`; every agent request re-reads this
row, so setting `revoked_at` kills all outstanding tokens for the grant at once.
Mirrors the Prisma AgentGrant model:
  - id              String   @id @default(cuid())
  - userId          String                         → "userId" (FK to users,
                                                      no SQLAlchemy model —
                                                      Prisma-owned, plain
                                                      String like Payment.userId)
  - clientId        String                         → "clientId" (OAuth client id)
  - scopes          String                         space-separated, e.g.
                                                   "chat charts:read"
  - dailyCreditCap  Int?                           → "dailyCreditCap"; NULL = no
                                                   cap chosen yet (Phase 3 owns
                                                   the default and enforcement)
  - revokedAt       DateTime?                      → "revokedAt"
  - createdAt       DateTime @default(now())       → "createdAt"

  @@index([userId])
  @@index([clientId])
  @@map("agent_grants")
"""

from __future__ import annotations

from datetime import datetime
from typing import Optional

from sqlalchemy import DateTime, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class AgentGrant(Base):
    __tablename__ = "agent_grants"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    user_id: Mapped[str] = mapped_column("userId", String, nullable=False, index=True)
    client_id: Mapped[str] = mapped_column(
        "clientId", String, nullable=False, index=True
    )
    scopes: Mapped[str] = mapped_column(String, nullable=False)
    daily_credit_cap: Mapped[Optional[int]] = mapped_column(
        "dailyCreditCap", Integer, nullable=True
    )
    revoked_at: Mapped[Optional[datetime]] = mapped_column(
        "revokedAt", DateTime(timezone=True), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        "createdAt",
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    @property
    def scope_set(self) -> frozenset[str]:
        return frozenset(self.scopes.split())
