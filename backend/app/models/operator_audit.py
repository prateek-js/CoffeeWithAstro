"""Prisma-owned audit metadata for managed administrative operators.

The table intentionally has no foreign key to ``users`` or mapped User ORM
class. Actor and target IDs persist through disabled/reset operations, while
credentials, request bodies, login names and network metadata stay out of the
audit history.
"""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import Index, String, func
from sqlalchemy.dialects.postgresql import TIMESTAMP
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class OperatorAuditEvent(Base):
    __tablename__ = "operator_audit_events"
    __table_args__ = (
        Index(
            "operator_audit_events_targetOperatorId_createdAt_idx",
            "targetOperatorId",
            "createdAt",
        ),
    )

    id: Mapped[str] = mapped_column(String, primary_key=True)
    actor_user_id: Mapped[str] = mapped_column(
        "actorUserId", String, nullable=False
    )
    target_operator_id: Mapped[str] = mapped_column(
        "targetOperatorId", String, nullable=False
    )
    action: Mapped[str] = mapped_column(String, nullable=False)
    outcome: Mapped[str] = mapped_column(String, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        "createdAt",
        TIMESTAMP(timezone=True, precision=3),
        server_default=func.now(),
        nullable=False,
    )
