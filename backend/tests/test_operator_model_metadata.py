import importlib
from pathlib import Path
import re

from sqlalchemy.dialects.postgresql import TIMESTAMP

from app.database import Base
import app.models  # noqa: F401


ROOT = Path(__file__).parents[2]
SCHEMA = (ROOT / "frontend/prisma/schema.prisma").read_text()
MIGRATION_FILE = ROOT / "frontend/prisma/migrations/0025_admin_operators/migration.sql"
MIGRATION = MIGRATION_FILE.read_text() if MIGRATION_FILE.is_file() else ""
USER = re.search(r"model User\s+\{(.*?)\n\}", SCHEMA, re.DOTALL).group(1)
AUDIT_MATCH = re.search(r"model OperatorAuditEvent\s+\{(.*?)\n\}", SCHEMA, re.DOTALL)
AUDIT_SCHEMA = AUDIT_MATCH.group(1) if AUDIT_MATCH else ""


def test_operator_user_fields_are_optional_and_kind_is_additive():
    for pattern in [
        r"\boperatorLogin\s+String\?\s+@unique",
        r"\boperatorPasswordHash\s+String\?[^\n]*",
        r"\boperatorCredentialsVersion\s+Int\s+@default\(0\)",
        r"\boperatorDisabledAt\s+DateTime\?\s+@db\.Timestamptz\(3\)",
    ]:
        assert re.search(pattern, USER), pattern
    for kind in ("PERSONAL", "INTEGRATION", "ADMIN_OPERATOR"):
        assert re.search(rf"\b{kind}\b", re.search(
            r"enum AccountKind\s+\{(.*?)\n\}", SCHEMA, re.DOTALL
        ).group(1))
    sql = " ".join(MIGRATION.split())
    assert 'ALTER TYPE "AccountKind" ADD VALUE \'ADMIN_OPERATOR\';' in sql
    assert 'ALTER TABLE "users" ADD COLUMN "operatorLogin" TEXT;' in sql
    assert 'ALTER TABLE "users" ADD COLUMN "operatorPasswordHash" TEXT;' in sql
    assert (
        'ADD COLUMN "operatorCredentialsVersion" INTEGER NOT NULL DEFAULT 0;'
    ) in sql
    assert 'ADD COLUMN "operatorDisabledAt" TIMESTAMPTZ(3);' in sql
    assert not re.search(r"\b(?:UPDATE|DELETE FROM|DROP TABLE)\s+users\b", sql, re.I)


def test_operator_login_is_unique_normalized_and_machine_bounded():
    sql = " ".join(MIGRATION.split())
    assert 'CREATE UNIQUE INDEX "users_operatorLogin_key" ON "users"("operatorLogin");' in sql
    assert 'ADD CONSTRAINT "users_operatorLogin_canonical_check"' in sql
    assert 'CHECK ("operatorLogin" IS NULL OR' in sql
    assert '"operatorLogin" = lower(btrim("operatorLogin"))' in sql
    assert 'length("operatorLogin") BETWEEN 3 AND 64' in sql
    assert "\"operatorLogin\" ~ '^[a-z0-9][a-z0-9._-]*$'" in sql


def test_operator_audit_migration_contains_only_safe_metadata():
    table = re.search(
        r'CREATE TABLE "operator_audit_events" \((.*?)\);',
        MIGRATION,
        re.DOTALL,
    )
    assert table is not None
    columns = " ".join(table.group(1).split())
    for column in ("id", "actorUserId", "targetOperatorId", "action", "outcome"):
        assert f'"{column}" TEXT NOT NULL' in columns
    assert '"createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP' in columns
    for forbidden in ("password", "requestBody", "ipAddress", "operatorLogin"):
        assert forbidden not in columns
    assert 'CREATE INDEX "operator_audit_events_targetOperatorId_createdAt_idx"' in sql_normalize(MIGRATION)
    for name in ("actorUserId", "targetOperatorId", "createdAt", "outcome"):
        assert name in AUDIT_SCHEMA
    assert '@default(now()) @db.Timestamptz(3)' in AUDIT_SCHEMA
    assert '@@index([targetOperatorId, createdAt])' in AUDIT_SCHEMA
    assert '@@map("operator_audit_events")' in AUDIT_SCHEMA


def sql_normalize(sql: str) -> str:
    return " ".join(sql.split())


def test_operator_audit_sqlalchemy_mirror_has_no_users_foreign_keys():
    model = importlib.import_module("app.models.operator_audit").OperatorAuditEvent
    table = model.__table__
    assert table.name == "operator_audit_events"
    assert set(table.c.keys()) == {
        "id", "actorUserId", "targetOperatorId", "action", "outcome", "createdAt"
    }
    assert table.c.id.primary_key
    assert isinstance(table.c.createdAt.type, TIMESTAMP)
    assert table.c.createdAt.type.timezone is True
    assert table.c.createdAt.type.precision == 3
    assert table.c.createdAt.nullable is False
    assert table.c.createdAt.server_default is not None
    assert all(not column.foreign_keys for column in table.c)
    assert any(
        list(index.columns.keys()) == ["targetOperatorId", "createdAt"]
        for index in table.indexes
    )


def test_operator_audit_registers_without_prisma_users_or_reference_errors():
    assert "users" not in Base.metadata.tables
    assert "operator_audit_events" in Base.metadata.tables
    sorted_names = {table.name for table in Base.metadata.sorted_tables}
    assert "operator_audit_events" in sorted_names
    assert "agent_grants" in sorted_names
