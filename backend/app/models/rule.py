"""
SQLAlchemy model for the `rules` table.

Mirrors the Prisma Rule model:
  - id            String   @id @default(cuid())  → String PK
  - userId        String                          → "userId"
  - name          String
  - categoryId    String?                         → "categoryId" (nullable FK)
  - conditionTree Json                            → "conditionTree" (JSONB)
  - sentiment     String
  - strength      Int
  - summary       String
  - isAdminRule   Boolean  @default(false)        → "isAdminRule"
  - tier          RuleTier @default(FREE)         → "tier" (mapped as plain String)
  - description   String?
  - createdAt     DateTime @default(now())        → "createdAt"
  - updatedAt     DateTime @updatedAt             → "updatedAt"

Table name: "rules"  (@@map("rules") in Prisma)

The `conditionTree` column uses PostgreSQL JSONB with a GIN index (added in the
migration SQL — not expressed in the ORM mapping, as that is Prisma/migration
territory).
"""

from __future__ import annotations

from datetime import datetime
from typing import Optional

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, func
from sqlalchemy.dialects.postgresql import ENUM, JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base

# Prisma created `tier` as the Postgres enum "RuleTier" (migration 0002);
# declare it so INSERT sends the enum type, not VARCHAR.
rule_tier_enum = ENUM("FREE", "PREMIUM", name="RuleTier", create_type=False)


class Rule(Base):
    __tablename__ = "rules"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    user_id: Mapped[str] = mapped_column("userId", String, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String, nullable=False)
    category_id: Mapped[Optional[str]] = mapped_column(
        "categoryId",
        String,
        ForeignKey("categories.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    condition_tree: Mapped[dict] = mapped_column("conditionTree", JSONB, nullable=False)
    sentiment: Mapped[str] = mapped_column(String, nullable=False)
    strength: Mapped[int] = mapped_column(Integer, nullable=False)
    summary: Mapped[str] = mapped_column(String, nullable=False)
    is_admin_rule: Mapped[bool] = mapped_column(
        "isAdminRule", Boolean, nullable=False, default=False
    )
    tier: Mapped[str] = mapped_column(rule_tier_enum, nullable=False, default="FREE")
    description: Mapped[Optional[str]] = mapped_column(String, nullable=True)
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
    category: Mapped[Optional["Category"]] = relationship(  # type: ignore[name-defined]  # noqa: F821
        "Category", back_populates="rules"
    )
