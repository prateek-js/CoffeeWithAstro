"""
SQLAlchemy model for the `agent_daily_usage` table (TASK-053, Phase 3).

One row per (agent grant, UTC day) tallying the credits that grant's billed
agent requests consumed against its DAILY cap. Written ONLY via atomic
conditional upserts (see app/services/agent_usage.py):

    INSERT ... ON CONFLICT (grant_id, day) DO UPDATE
      SET credits_used = credits_used + :rate
      WHERE credits_used + :rate <= :cap

so two concurrent requests for the same grant can never both squeeze past
the cap — the winner is decided by the row's unique index, not by a
read-then-write race. RETURNING tells the caller whether its increment
landed (row back = admitted, no row = cap reached).

Mirrors the Prisma AgentDailyUsage model:
  - id          String  @id @default(cuid())
  - grantId     String                              FK -> agent_grants.id
  - day         DateTime @db.Date   (UTC calendar day the usage counts in)
  - creditsUsed Int
  - createdAt   DateTime @default(now())

  @@unique([grantId, day])
  @@index([grantId])
  @@map("agent_daily_usage")
"""

from __future__ import annotations

from datetime import date, datetime
from sqlalchemy import Date, DateTime, ForeignKey, Integer, String, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class AgentDailyUsage(Base):
    __tablename__ = "agent_daily_usage"

    __table_args__ = (
        UniqueConstraint("grantId", "day", name="agent_daily_usage_grantId_day_key"),
    )

    id: Mapped[str] = mapped_column(String, primary_key=True)
    grant_id: Mapped[str] = mapped_column(
        "grantId",
        String,
        ForeignKey("agent_grants.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    # UTC calendar day (midnight-to-midnight) the usage counts against.
    day: Mapped[date] = mapped_column(Date, nullable=False)
    credits_used: Mapped[int] = mapped_column("creditsUsed", Integer, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        "createdAt",
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
