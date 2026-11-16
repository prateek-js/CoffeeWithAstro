"""
SQLAlchemy model for the `consultation_packages` table.

Admin-configurable consultation cards shown on /contact-us and the home
page. Mirrors the Prisma ConsultationPackage model (@@map
"consultation_packages"); seeded by frontend migration 0018.
"""

from __future__ import annotations

from datetime import datetime
from typing import List

from sqlalchemy import ARRAY, DateTime, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class ConsultationPackage(Base):
    __tablename__ = "consultation_packages"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    title: Mapped[str] = mapped_column(String, nullable=False)
    price_inr: Mapped[int] = mapped_column("priceInr", Integer, nullable=False)
    sort_order: Mapped[int] = mapped_column("sortOrder", Integer, nullable=False)
    duration: Mapped[str] = mapped_column(String, nullable=False)
    scope: Mapped[str] = mapped_column(String, nullable=False)
    summary: Mapped[str] = mapped_column(String, nullable=False)
    includes: Mapped[List[str]] = mapped_column(ARRAY(String), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        "createdAt",
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        "updatedAt",
        DateTime(timezone=True),
        nullable=False,
        # Prisma's @updatedAt is application-side: no DB default, so the ORM
        # supplies it on INSERT and bumps it on UPDATE.
        default=func.now(),
        onupdate=func.now(),
    )
