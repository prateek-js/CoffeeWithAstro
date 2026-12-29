-- CreateEnum
CREATE TYPE "AccountKind" AS ENUM ('PERSONAL', 'INTEGRATION');

-- AlterTable
ALTER TABLE "users" ADD COLUMN "accountKind" "AccountKind" NOT NULL DEFAULT 'PERSONAL';
ALTER TABLE "users" ADD COLUMN "integrationLogin" TEXT;
ALTER TABLE "users" ADD COLUMN "passwordHash" TEXT;
ALTER TABLE "users" ADD COLUMN "disabledAt" TIMESTAMPTZ(3);
ALTER TABLE "users" ADD COLUMN "credentialsVersion" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "users" ADD CONSTRAINT "users_integrationLogin_normalized_check" CHECK ("integrationLogin" IS NULL OR (
        "integrationLogin" = lower(btrim("integrationLogin"))
        AND length("integrationLogin") BETWEEN 3 AND 64
    )
);

-- CreateTable
CREATE TABLE "integration_audit_events" (
    "id" TEXT NOT NULL,
    "actorUserId" TEXT NOT NULL,
    "integrationUserId" TEXT NOT NULL,
    "grantId" TEXT,
    "action" TEXT NOT NULL,
    "outcome" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "integration_audit_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "integration_audit_events_integrationUserId_createdAt_idx" ON "integration_audit_events"("integrationUserId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "users_integrationLogin_key" ON "users"("integrationLogin");
