-- Preserve the authenticated OAuth actor's safe IDs on newly ingested charts.
-- Nullable columns keep pre-0024 rows unattributed; they are deliberately not
-- ownership relations, so rotation, revocation, or client removal cannot
-- relink chart ownership or erase the original consent attribution.
ALTER TABLE "partner_charts" ADD COLUMN "actorGrantId" TEXT;
ALTER TABLE "partner_charts" ADD COLUMN "actorClientId" TEXT;

-- Database-atomic login failure windows shared by all Next.js instances.
-- HMAC keys replace raw logins/network identifiers; there are no credentials,
-- profile attributes, request bodies, or user relations in this table.
CREATE TABLE "integration_login_throttles" (
    "key" CHAR(64) NOT NULL,
    "failureCount" INTEGER NOT NULL DEFAULT 0,
    "windowStartedAt" TIMESTAMPTZ(3) NOT NULL,
    "lockedUntil" TIMESTAMPTZ(3),
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "integration_login_throttles_pkey" PRIMARY KEY ("key")
);

CREATE INDEX "integration_login_throttles_expiresAt_idx"
    ON "integration_login_throttles"("expiresAt");
