-- CreateTable
CREATE TABLE "sky_place_provider_state" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "nextAllowedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sky_place_provider_state_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sky_place_cache" (
    "queryHash" CHAR(64) NOT NULL,
    "results" JSONB NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "sky_place_cache_pkey" PRIMARY KEY ("queryHash")
);

-- CreateTable
CREATE TABLE "sky_public_usage" (
    "key" CHAR(64) NOT NULL,
    "kind" TEXT NOT NULL,
    "windowStart" TIMESTAMPTZ(3) NOT NULL,
    "requestCount" INTEGER NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "sky_public_usage_pkey" PRIMARY KEY ("key","kind","windowStart")
);

-- CreateIndex
CREATE INDEX "sky_place_cache_expiresAt_idx" ON "sky_place_cache"("expiresAt");

-- CreateIndex
CREATE INDEX "sky_public_usage_expiresAt_idx" ON "sky_public_usage"("expiresAt");

-- Seed the singleton gate using migration application time.
INSERT INTO "sky_place_provider_state" ("id", "nextAllowedAt")
VALUES (1, CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;
