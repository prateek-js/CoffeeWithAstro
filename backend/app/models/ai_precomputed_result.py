"""
SQLAlchemy model for the `ai_precomputed_result` table
(docs/ai-response-cache-design.md, Phase 2A).

One durable generated result per (chart, kind, variant) — e.g. the yearly
report for one year. No TTL: it is served while `inputsHash` still matches
the chart's current inputs. Read and written only through
app/services/precomputed_results.py.

Mirrors the Prisma AiPrecomputedResult model:
  - id         String   @id @default(cuid())
  - kundliId   String                          FK -> kundlis.id ON DELETE CASCADE
  - kind       String
  - variant    String
  - inputsHash String
  - content    Json
  - engine     String
  - model      String
  - createdAt  DateTime @default(now())
  - updatedAt  DateTime @default(now())

  @@unique([kundliId, kind, variant]) @@index([kundliId])
  @@map("ai_precomputed_result")
"""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, String, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class AiPrecomputedResult(Base):
    __tablename__ = "ai_precomputed_result"

    __table_args__ = (
        UniqueConstraint(
            "kundliId", "kind", "variant", name="ai_precomputed_result_kundliId_kind_variant_key"
        ),
    )

    id: Mapped[str] = mapped_column(String, primary_key=True)
    kundli_id: Mapped[str] = mapped_column(
        "kundliId",
        String,
        ForeignKey("kundlis.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    kind: Mapped[str] = mapped_column(String, nullable=False)
    variant: Mapped[str] = mapped_column(String, nullable=False)
    inputs_hash: Mapped[str] = mapped_column("inputsHash", String, nullable=False)
    content: Mapped[dict] = mapped_column(JSONB, nullable=False)
    engine: Mapped[str] = mapped_column(String, nullable=False)
    model: Mapped[str] = mapped_column(String, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        "createdAt", DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        "updatedAt", DateTime(timezone=True), server_default=func.now(), nullable=False
    )
