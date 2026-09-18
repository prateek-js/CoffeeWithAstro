-- CreateTable
CREATE TABLE "three_d_chart_config" (
    "id" TEXT NOT NULL DEFAULT 'singleton',
    "priceInRupees" INTEGER NOT NULL DEFAULT 499,
    "durationDays" INTEGER NOT NULL DEFAULT 180,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "three_d_chart_config_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "three_d_chart_access" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kundliId" TEXT NOT NULL,
    "purchasedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "three_d_chart_access_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "three_d_chart_access_userId_kundliId_key" ON "three_d_chart_access"("userId", "kundliId");

-- CreateIndex
CREATE INDEX "three_d_chart_access_expiresAt_idx" ON "three_d_chart_access"("expiresAt");

-- AddForeignKey
ALTER TABLE "three_d_chart_access" ADD CONSTRAINT "three_d_chart_access_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "three_d_chart_access" ADD CONSTRAINT "three_d_chart_access_kundliId_fkey" FOREIGN KEY ("kundliId") REFERENCES "kundlis"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- SeedData: the single default pricing config row (₹499 / 180 days),
-- matching docs/3D_CHART_PLAN.md's default terms. Behavior is unchanged
-- until an admin edits it via the TASK-015 admin UI.
INSERT INTO "three_d_chart_config" ("id", "priceInRupees", "durationDays", "updatedAt")
VALUES ('singleton', 499, 180, CURRENT_TIMESTAMP);
