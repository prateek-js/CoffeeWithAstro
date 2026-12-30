-- Add a managed administrative identity kind without reclassifying existing users.
ALTER TYPE "AccountKind" ADD VALUE 'ADMIN_OPERATOR';

-- All new credential lifecycle fields are nullable or safely defaulted.
ALTER TABLE "users" ADD COLUMN "operatorLogin" TEXT;
ALTER TABLE "users" ADD COLUMN "operatorPasswordHash" TEXT;
ALTER TABLE "users" ADD COLUMN "operatorCredentialsVersion" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "users" ADD COLUMN "operatorDisabledAt" TIMESTAMPTZ(3);
ALTER TABLE "users" ADD CONSTRAINT "users_operatorLogin_canonical_check" CHECK ("operatorLogin" IS NULL OR (
        "operatorLogin" = lower(btrim("operatorLogin"))
        AND length("operatorLogin") BETWEEN 3 AND 64
        AND "operatorLogin" ~ '^[a-z0-9][a-z0-9._-]*$'
    )
);

-- Audit only stable actor/target IDs, safe actions/outcomes and UTC millisecond time.
CREATE TABLE "operator_audit_events" (
    "id" TEXT NOT NULL,
    "actorUserId" TEXT NOT NULL,
    "targetOperatorId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "outcome" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "operator_audit_events_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "operator_audit_events_targetOperatorId_createdAt_idx"
    ON "operator_audit_events"("targetOperatorId", "createdAt");

CREATE UNIQUE INDEX "users_operatorLogin_key" ON "users"("operatorLogin");
