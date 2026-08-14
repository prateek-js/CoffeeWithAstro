"""
SQLAlchemy model for the `chart_cache` table.

Mirrors the Prisma ChartCache model:
  - id          String   @id @default(cuid())   → String PK
  - kundliId    String                           → "kundliId"
  - houseSystem String                           → "houseSystem"
  - cacheDate   DateTime                         → "cacheDate"
  - chartData   Json                             → "chartData" (JSON/JSONB)
  - createdAt   DateTime @default(now())         → "createdAt"

  @@unique([kundliId, houseSystem, cacheDate])
  @@map("chart_cache")
"""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, String, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class ChartCache(Base):
    __tablename__ = "chart_cache"

    __table_args__ = (
        UniqueConstraint("kundliId", "houseSystem", "cacheDate", name="chart_cache_kundliId_houseSystem_cacheDate_key"),
    )

    id: Mapped[str] = mapped_column(String, primary_key=True)
    kundli_id: Mapped[str] = mapped_column(
        "kundliId",
        String,
        ForeignKey("kundlis.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    house_system: Mapped[str] = mapped_column("houseSystem", String, nullable=False)
    cache_date: Mapped[datetime] = mapped_column(
        "cacheDate", DateTime(timezone=True), nullable=False
    )
    chart_data: Mapped[dict] = mapped_column("chartData", JSONB, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        "createdAt",
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    # Relationships
    kundli: Mapped["Kundli"] = relationship(  # type: ignore[name-defined]  # noqa: F821
        "Kundli", back_populates="chart_caches"
    )
