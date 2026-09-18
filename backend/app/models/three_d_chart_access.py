"""
SQLAlchemy model for the `three_d_chart_access` table (TASK-012).

Per-(user, kundli) access grant for the 3D Celestial Birth Chart Reader,
created/extended by the "three_d_chart" payment kind's `apply_effect`
(TASK-013) — mirrors SubscriptionPlan's extend-if-future/reset-if-lapsed
rule. Mirrors the Prisma ThreeDChartAccess model:
  - id          String   @id @default(cuid())
  - userId      String                          → "userId" (FK to users,
                                                    no SQLAlchemy model —
                                                    Prisma-owned, plain
                                                    String like Kundli.userId)
  - kundliId    String                          → "kundliId" (FK to kundlis)
  - purchasedAt DateTime @default(now())        → "purchasedAt"
  - expiresAt   DateTime                        → "expiresAt"
  - active      Boolean  @default(true)

  @@unique([userId, kundliId])
  @@index([expiresAt])
  @@map("three_d_chart_access")
"""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, String, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class ThreeDChartAccess(Base):
    __tablename__ = "three_d_chart_access"

    __table_args__ = (
        UniqueConstraint("userId", "kundliId", name="three_d_chart_access_userId_kundliId_key"),
    )

    id: Mapped[str] = mapped_column(String, primary_key=True)
    user_id: Mapped[str] = mapped_column("userId", String, nullable=False, index=True)
    kundli_id: Mapped[str] = mapped_column(
        "kundliId",
        String,
        ForeignKey("kundlis.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    purchased_at: Mapped[datetime] = mapped_column(
        "purchasedAt",
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    expires_at: Mapped[datetime] = mapped_column(
        "expiresAt", DateTime(timezone=True), nullable=False, index=True
    )
    active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)

    # Relationships
    kundli: Mapped["Kundli"] = relationship(  # type: ignore[name-defined]  # noqa: F821
        "Kundli"
    )
