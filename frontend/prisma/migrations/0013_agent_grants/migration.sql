-- TASK-053 Phase 1: per-(user, agent client) grants for user-connected agents.
-- Checked by the backend on every agent request; revokedAt kills the grant's
-- tokens immediately. `scopes` is space-separated. dailyCreditCap NULL = no cap
-- chosen yet (default + enforcement land in Phase 3).
-- CreateTable
CREATE TABLE "agent_grants" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "scopes" TEXT NOT NULL,
    "dailyCreditCap" INTEGER,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "agent_grants_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "agent_grants_userId_idx" ON "agent_grants"("userId");

-- CreateIndex
CREATE INDEX "agent_grants_clientId_idx" ON "agent_grants"("clientId");

-- AddForeignKey
ALTER TABLE "agent_grants" ADD CONSTRAINT "agent_grants_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
