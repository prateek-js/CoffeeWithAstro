-- CreateTable
CREATE TABLE "transit_timeline_config" (
    "id" TEXT NOT NULL DEFAULT 'singleton',
    "priceInRupees" INTEGER NOT NULL DEFAULT 299,
    "durationDays" INTEGER NOT NULL DEFAULT 180,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "transit_timeline_config_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "transit_timeline_access" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kundliId" TEXT NOT NULL,
    "purchasedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "transit_timeline_access_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "transit_timeline_access_userId_kundliId_key" ON "transit_timeline_access"("userId", "kundliId");

-- CreateIndex
CREATE INDEX "transit_timeline_access_expiresAt_idx" ON "transit_timeline_access"("expiresAt");

-- AddForeignKey
ALTER TABLE "transit_timeline_access" ADD CONSTRAINT "transit_timeline_access_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transit_timeline_access" ADD CONSTRAINT "transit_timeline_access_kundliId_fkey" FOREIGN KEY ("kundliId") REFERENCES "kundlis"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- SeedData: the single default pricing config row (₹299 / 180 days).
-- Behavior is unchanged until an admin edits it via the TASK-035 admin UI.
INSERT INTO "transit_timeline_config" ("id", "priceInRupees", "durationDays", "updatedAt")
VALUES ('singleton', 299, 180, CURRENT_TIMESTAMP);
