"""
SQLAlchemy model for the `condition_types` table.

Mirrors the Prisma ConditionType model:
  - id          String   @id @default(cuid())  → String PK
  - name        String
  - slug        String   @unique
  - paramSchema Json                            → "paramSchema" (JSONB)
  - createdAt   DateTime @default(now())        → "createdAt"
  - createdBy   String                          → "createdBy"

Table name: "condition_types"  (@@map("condition_types") in Prisma)
"""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import DateTime, String, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class ConditionType(Base):
    __tablename__ = "condition_types"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    name: Mapped[str] = mapped_column(String, nullable=False)
    slug: Mapped[str] = mapped_column(String, nullable=False, unique=True, index=True)
    param_schema: Mapped[dict] = mapped_column("paramSchema", JSONB, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        "createdAt",
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    created_by: Mapped[str] = mapped_column("createdBy", String, nullable=False)
