"""
SQLAlchemy model for the `categories` table.

Mirrors the Prisma Category model:
  - id        String   @id @default(cuid())  → String PK
  - name      String
  - slug      String   @unique
  - createdAt DateTime @default(now())        → "createdAt"

Table name: "categories"  (@@map("categories") in Prisma)
"""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import DateTime, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class Category(Base):
    __tablename__ = "categories"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    name: Mapped[str] = mapped_column(String, nullable=False)
    slug: Mapped[str] = mapped_column(String, nullable=False, unique=True, index=True)
    created_at: Mapped[datetime] = mapped_column(
        "createdAt",
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    # Relationships
    rules: Mapped[list["Rule"]] = relationship(  # type: ignore[name-defined]  # noqa: F821
        "Rule", back_populates="category"
    )
