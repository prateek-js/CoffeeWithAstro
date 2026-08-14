"""
SQLAlchemy model for the `kundlis` table.

Mirrors the Prisma Kundli model exactly:
  - id           String  @id @default(cuid())  → String PK
  - userId       String                         → "userId" column (Prisma camelCase)
  - name         String
  - dateOfBirth  DateTime                       → "dateOfBirth"
  - timeOfBirth  String                         → "timeOfBirth"
  - placeOfBirth String                         → "placeOfBirth"
  - latitude     Float?
  - longitude    Float?
  - createdAt    DateTime @default(now())        → "createdAt"
  - updatedAt    DateTime @updatedAt             → "updatedAt"

Table name: "kundlis"  (@@map("kundlis") in Prisma)
"""

from __future__ import annotations

from datetime import datetime
from typing import Optional

from sqlalchemy import DateTime, Double, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class Kundli(Base):
    __tablename__ = "kundlis"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    user_id: Mapped[str] = mapped_column("userId", String, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String, nullable=False)
    date_of_birth: Mapped[datetime] = mapped_column(
        "dateOfBirth", DateTime(timezone=True), nullable=False
    )
    time_of_birth: Mapped[str] = mapped_column("timeOfBirth", String, nullable=False)
    place_of_birth: Mapped[str] = mapped_column("placeOfBirth", String, nullable=False)
    latitude: Mapped[Optional[float]] = mapped_column(Double, nullable=True)
    longitude: Mapped[Optional[float]] = mapped_column(Double, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        "createdAt",
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        "updatedAt",
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )

    # Relationships
    chart_caches: Mapped[list["ChartCache"]] = relationship(  # type: ignore[name-defined]  # noqa: F821
        "ChartCache", back_populates="kundli", cascade="all, delete-orphan"
    )
