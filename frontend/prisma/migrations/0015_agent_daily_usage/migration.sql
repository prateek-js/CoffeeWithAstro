-- TASK-053 Phase 3: per-(grant, UTC day) credit tally for the agent API's
-- daily cap. One row per (grantId, day); the FastAPI backend writes it only
-- through atomic conditional upserts (ON CONFLICT (grantId, day) DO UPDATE
-- ... WHERE creditsUsed + rate <= cap), so the unique index below is what
-- makes concurrent cap enforcement race-safe. AgentGrant.dailyCreditCap
-- (0013) stays the grant's own cap; NULL there means the backend's
-- configurable default (AGENT_DEFAULT_DAILY_CREDIT_CAP, default 5).

-- CreateTable
CREATE TABLE "agent_daily_usage" (
    "id" TEXT NOT NULL,
    "grantId" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "creditsUsed" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "agent_daily_usage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "agent_daily_usage_grantId_idx" ON "agent_daily_usage"("grantId");

-- CreateIndex
CREATE UNIQUE INDEX "agent_daily_usage_grantId_day_key" ON "agent_daily_usage"("grantId", "day");

-- AddForeignKey
ALTER TABLE "agent_daily_usage" ADD CONSTRAINT "agent_daily_usage_grantId_fkey" FOREIGN KEY ("grantId") REFERENCES "agent_grants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
