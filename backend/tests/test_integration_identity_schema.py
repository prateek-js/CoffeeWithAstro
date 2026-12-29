from pathlib import Path
import re

from app.database import Base
import app.models  # noqa: F401


ROOT = Path(__file__).parents[2]
SCHEMA = (ROOT / "frontend/prisma/schema.prisma").read_text()
MIGRATION = (
    ROOT / "frontend/prisma/migrations/0022_integration_identity/migration.sql"
).read_text()


def _normalized_sql(sql: str) -> str:
    return " ".join(sql.split())


def test_user_columns_are_backward_compatible_and_have_safe_defaults():
    sql = _normalized_sql(MIGRATION)

    assert "CREATE TYPE \"AccountKind\" AS ENUM ('PERSONAL', 'INTEGRATION')" in sql
    assert (
        'ALTER TABLE "users" ADD COLUMN "accountKind" "AccountKind" '
        "NOT NULL DEFAULT 'PERSONAL';"
    ) in sql
    assert 'ALTER TABLE "users" ADD COLUMN "integrationLogin" TEXT;' in sql
    assert 'ALTER TABLE "users" ADD COLUMN "passwordHash" TEXT;' in sql
    assert 'ALTER TABLE "users" ADD COLUMN "disabledAt" TIMESTAMPTZ(3);' in sql
    assert (
        'ALTER TABLE "users" ADD COLUMN "credentialsVersion" INTEGER '
        "NOT NULL DEFAULT 0;"
    ) in sql


def test_normalized_login_is_unique_and_checked_by_postgresql():
    sql = _normalized_sql(MIGRATION)

    assert 'CREATE UNIQUE INDEX "users_integrationLogin_key" ON "users"("integrationLogin");' in sql
    assert 'ADD CONSTRAINT "users_integrationLogin_normalized_check"' in sql
    assert 'CHECK ("integrationLogin" IS NULL OR' in sql
    assert '"integrationLogin" = lower(btrim("integrationLogin"))' in sql


def test_integration_audit_has_only_safe_metadata_and_utc_millisecond_time():
    table_match = re.search(
        r'CREATE TABLE "integration_audit_events" \((.*?)\);',
        MIGRATION,
        flags=re.DOTALL,
    )
    assert table_match is not None
    columns = _normalized_sql(table_match.group(1))

    assert '"actorUserId" TEXT NOT NULL' in columns
    assert '"integrationUserId" TEXT NOT NULL' in columns
    assert '"grantId" TEXT' in columns
    assert '"grantId" TEXT NOT NULL' not in columns
    assert '"action" TEXT NOT NULL' in columns
    assert '"outcome" TEXT NOT NULL' in columns
    assert '"createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP' in columns
    for forbidden in ("password", "passwordHash", "requestBody", "body"):
        assert forbidden not in columns


def test_prisma_exposes_the_identity_contract_without_mapping_users_in_sqlalchemy():
    assert "enum AccountKind" in SCHEMA
    assert "accountKind        AccountKind @default(PERSONAL)" in SCHEMA
    assert "integrationLogin   String?     @unique" in SCHEMA
    assert "passwordHash       String?" in SCHEMA
    assert "disabledAt         DateTime?   @db.Timestamptz(3)" in SCHEMA
    assert "credentialsVersion Int         @default(0)" in SCHEMA
    assert "model IntegrationAuditEvent" in SCHEMA
    assert "users" not in Base.metadata.tables
