"""Prisma/SQLAlchemy parity and persistence safety for partner ingestion."""
from __future__ import annotations

from pathlib import Path
import re

from sqlalchemy import CHAR, DateTime, Integer, String, VARCHAR
from sqlalchemy.dialects.postgresql import JSONB

from app.database import Base
from app.models.partner import (
    PartnerChart,
    PartnerQuestion,
    PartnerSubmission,
    PartnerUsage,
    IntegrationLoginThrottle,
)

ROOT = Path(__file__).parents[2]
MIGRATION_PATHS = (
    ROOT / "frontend/prisma/migrations/0023_partner_ingestion/migration.sql",
    ROOT / "frontend/prisma/migrations/0024_partner_hardening/migration.sql",
)
MODELS = (PartnerChart, PartnerQuestion, PartnerSubmission, PartnerUsage, IntegrationLoginThrottle)

# Each expected column is (SQLAlchemy type, length/precision, nullable, server default).
EXPECTED = {
    "partner_charts": {
        "id": (String, None, False, None),
        "chartRef": (String, None, False, None),
        "kundliId": (String, None, False, None),
        "integrationUserId": (String, None, False, None),
        "actorGrantId": (String, None, True, None),
        "actorClientId": (String, None, True, None),
        "consentPolicy": (String, None, False, "'subject_consent'"),
        "consentPolicyVersion": (String, None, False, None),
        "consentPurposes": (JSONB, None, False, None),
        "consentAttestedAt": (DateTime, 3, False, None),
        "retention": (String, None, False, "'until_deleted'"),
        "status": (String, None, False, "'PROCESSING'"),
        "failureCode": (String, None, True, None),
        "createdAt": (DateTime, 3, False, "now()"),
        "updatedAt": (DateTime, 3, False, "now()"),
    },
    "partner_questions": {
        "id": (String, None, False, None),
        "questionRef": (String, None, False, None),
        "chartId": (String, None, False, None),
        "questionText": (String, None, False, None),
        "status": (String, None, False, "'RECEIVED'"),
        "createdAt": (DateTime, 3, False, "now()"),
        "updatedAt": (DateTime, 3, False, "now()"),
    },
    "partner_submissions": {
        "id": (String, None, False, None),
        "integrationUserId": (String, None, False, None),
        "chartId": (String, None, False, None),
        "operation": (String, None, False, None),
        "clientSubmissionKey": (VARCHAR, 128, False, None),
        "requestFingerprint": (CHAR, 64, False, None),
        "resourceKind": (String, None, False, None),
        "resourceRef": (String, None, False, None),
        "state": (String, None, False, "'PROCESSING'"),
        "attempt": (Integer, None, False, "1"),
        "leaseExpiresAt": (DateTime, 3, True, None),
        "response": (JSONB, None, True, None),
        "error": (JSONB, None, True, None),
        "createdAt": (DateTime, 3, False, "now()"),
        "updatedAt": (DateTime, 3, False, "now()"),
    },
    "integration_login_throttles": {
        "key": (CHAR, 64, False, None),
        "failureCount": (Integer, None, False, "0"),
        "windowStartedAt": (DateTime, 3, False, None),
        "lockedUntil": (DateTime, 3, True, None),
        "expiresAt": (DateTime, 3, False, None),
        "updatedAt": (DateTime, 3, False, "now()"),
    },
    "partner_usage": {
        "key": (CHAR, 64, False, None),
        "kind": (String, None, False, None),
        "windowStart": (DateTime, 3, False, None),
        "requestCount": (Integer, None, False, "0"),
        "expiresAt": (DateTime, 3, False, None),
    },
}

PYTHON_FIELDS = {
    "integration_login_throttles": {
        "key": "key", "failureCount": "failure_count",
        "windowStartedAt": "window_started_at", "lockedUntil": "locked_until",
        "expiresAt": "expires_at", "updatedAt": "updated_at",
    },
    "partner_charts": {
        "id": "id", "chartRef": "chart_ref", "kundliId": "kundli_id",
        "integrationUserId": "integration_user_id",
        "actorGrantId": "actor_grant_id", "actorClientId": "actor_client_id",
        "consentPolicy": "consent_policy",
        "consentPolicyVersion": "consent_policy_version", "consentPurposes": "consent_purposes",
        "consentAttestedAt": "consent_attested_at", "retention": "retention", "status": "status",
        "failureCode": "failure_code", "createdAt": "created_at", "updatedAt": "updated_at",
    },
    "partner_questions": {
        "id": "id", "questionRef": "question_ref", "chartId": "chart_id",
        "questionText": "question_text", "status": "status", "createdAt": "created_at",
        "updatedAt": "updated_at",
    },
    "partner_submissions": {
        "id": "id", "integrationUserId": "integration_user_id", "chartId": "chart_id",
        "operation": "operation", "clientSubmissionKey": "client_submission_key",
        "requestFingerprint": "request_fingerprint", "resourceKind": "resource_kind",
        "resourceRef": "resource_ref", "state": "state", "attempt": "attempt",
        "leaseExpiresAt": "lease_expires_at", "response": "response", "error": "error",
        "createdAt": "created_at", "updatedAt": "updated_at",
    },
    "partner_usage": {
        "key": "key", "kind": "kind", "windowStart": "window_start",
        "requestCount": "request_count", "expiresAt": "expires_at",
    },
}


def _server_default(column):
    if column.server_default is None:
        return None
    if isinstance(column.server_default.arg, str):
        return column.server_default.arg
    return str(column.server_default.arg)


def test_columns_types_nullability_defaults_and_python_mappings_match():
    migration = " ".join((" ".join(path.read_text() for path in MIGRATION_PATHS)).split())
    for model in MODELS:
        table = model.__table__
        expected = EXPECTED[table.name]
        assert set(table.c.keys()) == set(expected)
        for name, (kind, size, nullable, default) in expected.items():
            column = table.c[name]
            assert isinstance(column.type, kind), (table.name, name, column.type)
            assert column.nullable is nullable, (table.name, name)
            assert _server_default(column) == default, (table.name, name)
            assert model.__mapper__.get_property_by_column(column).key == PYTHON_FIELDS[table.name][name]
            if kind in (CHAR, VARCHAR):
                assert column.type.length == size
            if kind is String:
                assert column.type.length is None
            assert f'"{name}"' in migration


def test_unique_references_idempotency_and_usage_keys_are_real_constraints():
    migration = " ".join((" ".join(path.read_text() for path in MIGRATION_PATHS)).split())
    expected_unique = {
        "partner_charts": {
            "partner_charts_chartRef_key": ("chartRef",),
            "partner_charts_kundliId_key": ("kundliId",),
        },
        "partner_questions": {
            "partner_questions_questionRef_key": ("questionRef",),
        },
        "partner_submissions": {
            "partner_submissions_integrationUserId_operation_clientSubmissionKey_key": (
                "integrationUserId", "operation", "clientSubmissionKey",
            ),
        },
        "partner_usage": {},
        "integration_login_throttles": {},
    }
    for model in MODELS:
        table = model.__table__
        actual = {
            constraint.name: tuple(column.name for column in constraint.columns)
            for constraint in table.constraints
            if constraint.__class__.__name__ == "UniqueConstraint"
        }
        assert actual == expected_unique[table.name]
        for name, columns in expected_unique[table.name].items():
            quoted = ", ".join(f'"{column}"' for column in columns)
            assert f'CREATE UNIQUE INDEX "{name}" ON "{table.name}"({quoted})' in migration
    assert tuple(c.name for c in PartnerUsage.__table__.primary_key.columns) == (
        "key", "kind", "windowStart",
    )
    assert 'CONSTRAINT "partner_usage_pkey" PRIMARY KEY ("key","kind","windowStart")' in migration


def test_cascade_relations_resolve_without_mapping_prisma_owned_users():
    expected = {
        "partner_charts": {"kundliId": "kundlis.id"},
        "partner_questions": {"chartId": "partner_charts.id"},
        "partner_submissions": {"chartId": "partner_charts.id"},
        "partner_usage": {},
        "integration_login_throttles": {},
    }
    for model in MODELS:
        table = model.__table__
        actual = {}
        for fk in table.foreign_keys:
            assert fk.target_fullname != "users.id"
            assert fk.ondelete == "CASCADE"
            actual[fk.parent.name] = fk.target_fullname
        assert actual == expected[table.name]
    assert "users" not in Base.metadata.tables
    Base.metadata.sorted_tables

    migration = " ".join((" ".join(path.read_text() for path in MIGRATION_PATHS)).split())
    for table, column, target in (
        ("partner_charts", "integrationUserId", "users"),
        ("partner_charts", "kundliId", "kundlis"),
        ("partner_questions", "chartId", "partner_charts"),
        ("partner_submissions", "integrationUserId", "users"),
        ("partner_submissions", "chartId", "partner_charts"),
    ):
        assert (
            f'FOREIGN KEY ("{column}") REFERENCES "{target}"("id") '
            "ON DELETE CASCADE ON UPDATE CASCADE"
        ) in migration, table


def test_every_partner_timestamp_is_utc_precision_three_in_both_mirrors():
    schema = (ROOT / "frontend/prisma/schema.prisma").read_text()
    migration = (" ".join(path.read_text() for path in MIGRATION_PATHS))
    timestamp_fields = {
        "PartnerChart": {"consentAttestedAt", "createdAt", "updatedAt"},
        "PartnerQuestion": {"createdAt", "updatedAt"},
        "PartnerSubmission": {"leaseExpiresAt", "createdAt", "updatedAt"},
        "PartnerUsage": {"windowStart", "expiresAt"},
        "IntegrationLoginThrottle": {"windowStartedAt", "lockedUntil", "expiresAt", "updatedAt"},
    }
    bodies = re.findall(
        r"model (PartnerChart|PartnerQuestion|PartnerSubmission|PartnerUsage|IntegrationLoginThrottle) \{(.*?)\n\}",
        schema,
        flags=re.DOTALL,
    )
    assert {name for name, _ in bodies} == set(timestamp_fields)
    for name, body in bodies:
        for field in timestamp_fields[name]:
            assert re.search(rf"^  {field} +DateTime\?? .*@db\.Timestamptz\(3\)$", body, re.MULTILINE)
    occurrences = re.findall(
        r'"(?:consentAttestedAt|createdAt|updatedAt|leaseExpiresAt|windowStart|windowStartedAt|lockedUntil|expiresAt)"'
        r" TIMESTAMPTZ\(3\)",
        migration,
    )
    assert len(occurrences) == sum(map(len, timestamp_fields.values()))
    for table in EXPECTED.values():
        for name, (kind, precision, _, _) in table.items():
            if kind is DateTime:
                column = next(model.__table__.c[name] for model in MODELS if name in model.__table__.c)
                assert column.type.precision == precision == 3
                assert column.type.timezone is True


def test_replay_fields_are_minimal_and_raw_request_columns_are_absent():
    assert isinstance(PartnerSubmission.__table__.c.response.type, JSONB)
    assert isinstance(PartnerSubmission.__table__.c.error.type, JSONB)
    assert isinstance(PartnerChart.__table__.c.consentPurposes.type, JSONB)
    assert "resourceKind" in PartnerSubmission.__table__.c
    assert "resourceRef" in PartnerSubmission.__table__.c
    for model in (PartnerChart, PartnerSubmission, PartnerUsage):
        normalized = {name.replace("_", "").lower() for name in model.__table__.c.keys()}
        assert not normalized.intersection({
            "rawrequest", "rawpayload", "requestbody", "requestpayload", "requesttext",
            "rawquery", "querylog", "password", "passwordhash", "credential", "credentials",
        })
