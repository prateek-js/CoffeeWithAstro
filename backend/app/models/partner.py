"""SQLAlchemy mirrors for partner-owned ingestion resources.

Prisma owns ``users``; integration user IDs therefore remain plain strings in
ORM metadata while migration 0023 enforces their database relationships.
"""
from __future__ import annotations

from datetime import datetime
from typing import Optional

from sqlalchemy import (
    CHAR,
    ForeignKey,
    Index,
    Integer,
    String,
    UniqueConstraint,
    VARCHAR,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, TIMESTAMP
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


_TIMESTAMP = TIMESTAMP(timezone=True, precision=3)


class PartnerChart(Base):
    __tablename__ = "partner_charts"
    __table_args__ = (
        UniqueConstraint("chartRef", name="partner_charts_chartRef_key"),
        UniqueConstraint("kundliId", name="partner_charts_kundliId_key"),
        Index("partner_charts_integrationUserId_idx", "integrationUserId"),
    )

    id: Mapped[str] = mapped_column(String, primary_key=True)
    chart_ref: Mapped[str] = mapped_column("chartRef", String, nullable=False)
    kundli_id: Mapped[str] = mapped_column(
        "kundliId", String, ForeignKey("kundlis.id", ondelete="CASCADE"), nullable=False
    )
    integration_user_id: Mapped[str] = mapped_column(
        "integrationUserId", String, nullable=False
    )
    actor_grant_id: Mapped[Optional[str]] = mapped_column(
        "actorGrantId", String, nullable=True
    )
    actor_client_id: Mapped[Optional[str]] = mapped_column(
        "actorClientId", String, nullable=True
    )
    consent_policy: Mapped[str] = mapped_column(
        "consentPolicy", String, server_default=text("'subject_consent'"), nullable=False
    )
    consent_policy_version: Mapped[str] = mapped_column(
        "consentPolicyVersion", String, nullable=False
    )
    consent_purposes: Mapped[list[str]] = mapped_column(
        "consentPurposes", JSONB, nullable=False
    )
    consent_attested_at: Mapped[datetime] = mapped_column(
        "consentAttestedAt", _TIMESTAMP, nullable=False
    )
    retention: Mapped[str] = mapped_column(
        String, server_default=text("'until_deleted'"), nullable=False
    )
    status: Mapped[str] = mapped_column(
        String, server_default=text("'PROCESSING'"), nullable=False
    )
    failure_code: Mapped[Optional[str]] = mapped_column(
        "failureCode", String, nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        "createdAt", _TIMESTAMP, server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        "updatedAt", _TIMESTAMP, server_default=func.now(), onupdate=func.now(), nullable=False
    )


class PartnerQuestion(Base):
    __tablename__ = "partner_questions"
    __table_args__ = (
        UniqueConstraint("questionRef", name="partner_questions_questionRef_key"),
        Index("partner_questions_chartId_idx", "chartId"),
    )

    id: Mapped[str] = mapped_column(String, primary_key=True)
    question_ref: Mapped[str] = mapped_column("questionRef", String, nullable=False)
    chart_id: Mapped[str] = mapped_column(
        "chartId", String, ForeignKey("partner_charts.id", ondelete="CASCADE"), nullable=False
    )
    question_text: Mapped[str] = mapped_column("questionText", String, nullable=False)
    status: Mapped[str] = mapped_column(
        String, server_default=text("'RECEIVED'"), nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        "createdAt", _TIMESTAMP, server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        "updatedAt", _TIMESTAMP, server_default=func.now(), onupdate=func.now(), nullable=False
    )


class PartnerSubmission(Base):
    __tablename__ = "partner_submissions"
    __table_args__ = (
        UniqueConstraint(
            "integrationUserId",
            "operation",
            "clientSubmissionKey",
            name="partner_submissions_integrationUserId_operation_clientSubmissionKey_key",
        ),
        Index("partner_submissions_integrationUserId_idx", "integrationUserId"),
        Index("partner_submissions_chartId_idx", "chartId"),
    )

    id: Mapped[str] = mapped_column(String, primary_key=True)
    integration_user_id: Mapped[str] = mapped_column(
        "integrationUserId", String, nullable=False
    )
    chart_id: Mapped[str] = mapped_column(
        "chartId", String, ForeignKey("partner_charts.id", ondelete="CASCADE"), nullable=False
    )
    operation: Mapped[str] = mapped_column(String, nullable=False)
    client_submission_key: Mapped[str] = mapped_column(
        "clientSubmissionKey", VARCHAR(128), nullable=False
    )
    request_fingerprint: Mapped[str] = mapped_column(
        "requestFingerprint", CHAR(64), nullable=False
    )
    resource_kind: Mapped[str] = mapped_column("resourceKind", String, nullable=False)
    resource_ref: Mapped[str] = mapped_column("resourceRef", String, nullable=False)
    state: Mapped[str] = mapped_column(
        String, server_default=text("'PROCESSING'"), nullable=False
    )
    attempt: Mapped[int] = mapped_column(Integer, server_default=text("1"), nullable=False)
    lease_expires_at: Mapped[Optional[datetime]] = mapped_column(
        "leaseExpiresAt", _TIMESTAMP, nullable=True
    )
    response: Mapped[Optional[dict]] = mapped_column(JSONB, nullable=True)
    error: Mapped[Optional[dict]] = mapped_column(JSONB, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        "createdAt", _TIMESTAMP, server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        "updatedAt", _TIMESTAMP, server_default=func.now(), onupdate=func.now(), nullable=False
    )


class PartnerUsage(Base):
    __tablename__ = "partner_usage"
    __table_args__ = (Index("partner_usage_expiresAt_idx", "expiresAt"),)

    key: Mapped[str] = mapped_column(CHAR(64), primary_key=True)
    kind: Mapped[str] = mapped_column(String, primary_key=True)
    window_start: Mapped[datetime] = mapped_column(
        "windowStart", _TIMESTAMP, primary_key=True
    )
    request_count: Mapped[int] = mapped_column(
        "requestCount", Integer, server_default=text("0"), nullable=False
    )
    expires_at: Mapped[datetime] = mapped_column(
        "expiresAt", _TIMESTAMP, nullable=False
    )


class IntegrationLoginThrottle(Base):
    """Hashed shared login/network failure windows; never raw identifiers."""

    __tablename__ = "integration_login_throttles"
    __table_args__ = (Index("integration_login_throttles_expiresAt_idx", "expiresAt"),)

    key: Mapped[str] = mapped_column(CHAR(64), primary_key=True)
    failure_count: Mapped[int] = mapped_column(
        "failureCount", Integer, server_default=text("0"), nullable=False
    )
    window_started_at: Mapped[datetime] = mapped_column(
        "windowStartedAt", _TIMESTAMP, nullable=False
    )
    locked_until: Mapped[Optional[datetime]] = mapped_column(
        "lockedUntil", _TIMESTAMP, nullable=True
    )
    expires_at: Mapped[datetime] = mapped_column(
        "expiresAt", _TIMESTAMP, nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        "updatedAt", _TIMESTAMP, server_default=func.now(), onupdate=func.now(), nullable=False
    )
