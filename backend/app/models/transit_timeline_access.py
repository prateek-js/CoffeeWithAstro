"""
SQLAlchemy model for the `transit_timeline_access` table (TASK-035).

Per-(user, kundli) access grant for the premium timeline-based transit
chart, created/extended by the "transit_timeline" payment kind's
`apply_effect` — a deliberate clone of ThreeDChartAccess (TASK-012),
mirroring SubscriptionPlan's extend-if-future/reset-if-lapsed rule.
Mirrors the Prisma TransitTimelineAccess model:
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
  @@map("transit_timeline_access")
"""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, String, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class TransitTimelineAccess(Base):
    __tablename__ = "transit_timeline_access"

    __table_args__ = (
        UniqueConstraint(
            "userId", "kundliId", name="transit_timeline_access_userId_kundliId_key"
        ),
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
