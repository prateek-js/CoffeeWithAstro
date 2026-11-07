-- TASK-053 Phase 2: OAuth 2.1 authorization server state for the Next.js
-- side (discovery, dynamic client registration, /oauth/authorize,
-- /oauth/token). AgentGrant (0013) stays the single authorization record
-- the FastAPI backend re-checks on every request; these tables carry only
-- the protocol state that leads to it. Codes and refresh tokens are stored
-- as SHA-256 hashes only — raw values exist solely in the authorize
-- redirect / token response.

-- CreateTable
CREATE TABLE "oauth_clients" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "redirectUris" JSONB NOT NULL,
    "registeredByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "oauth_clients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "oauth_auth_codes" (
    "id" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "redirectUri" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "codeChallenge" TEXT NOT NULL,
    "grantId" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "oauth_auth_codes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "oauth_refresh_tokens" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "grantId" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "oauth_refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "oauth_auth_codes_codeHash_key" ON "oauth_auth_codes"("codeHash");

-- CreateIndex
CREATE UNIQUE INDEX "oauth_refresh_tokens_tokenHash_key" ON "oauth_refresh_tokens"("tokenHash");

-- CreateIndex
CREATE INDEX "oauth_clients_registeredByUserId_idx" ON "oauth_clients"("registeredByUserId");

-- CreateIndex
CREATE INDEX "oauth_auth_codes_userId_idx" ON "oauth_auth_codes"("userId");

-- CreateIndex
CREATE INDEX "oauth_auth_codes_clientId_idx" ON "oauth_auth_codes"("clientId");

-- CreateIndex
CREATE INDEX "oauth_refresh_tokens_grantId_idx" ON "oauth_refresh_tokens"("grantId");

-- AddForeignKey
ALTER TABLE "oauth_clients" ADD CONSTRAINT "oauth_clients_registeredByUserId_fkey" FOREIGN KEY ("registeredByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "oauth_auth_codes" ADD CONSTRAINT "oauth_auth_codes_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "oauth_clients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "oauth_auth_codes" ADD CONSTRAINT "oauth_auth_codes_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "oauth_auth_codes" ADD CONSTRAINT "oauth_auth_codes_grantId_fkey" FOREIGN KEY ("grantId") REFERENCES "agent_grants"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "oauth_refresh_tokens" ADD CONSTRAINT "oauth_refresh_tokens_grantId_fkey" FOREIGN KEY ("grantId") REFERENCES "agent_grants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AgentGrant.clientId becomes a real FK to oauth_clients (it was a plain
-- string in 0013 because oauth_clients did not exist yet). Existing rows
-- keep working only if their clientId matches a registered client; grants
-- created before Phase 2 point at client ids that no longer exist, and the
-- FK below would reject the table data if any existed — there are none in
-- production yet (Phase 1 shipped no grant-writing endpoint), so the
-- constraint is safe to add.
ALTER TABLE "agent_grants" ADD CONSTRAINT "agent_grants_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "oauth_clients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- One grant per (user, client): the token endpoint upserts on this key, so
-- re-consenting updates the existing row instead of stacking duplicates.
CREATE UNIQUE INDEX "agent_grants_userId_clientId_key" ON "agent_grants"("userId", "clientId");
