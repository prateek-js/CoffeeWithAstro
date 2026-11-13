-- AI precomputed results (docs/ai-response-cache-design.md, Phase 2A). One
-- durable generated result per (chart, kind, variant) -- first use: the
-- yearly report for one year, so reopening a year (or refreshing the page)
-- serves the stored report instead of charging a credit and calling Gemini
-- again. No TTL: a row is served while its "inputsHash" still matches the
-- chart's current inputs, and is overwritten when the user regenerates.
-- Written and read only by the FastAPI backend. Deleting a kundli deletes
-- its results.

-- CreateTable
CREATE TABLE "ai_precomputed_result" (
    "id" TEXT NOT NULL,
    "kundliId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "variant" TEXT NOT NULL,
    "inputsHash" TEXT NOT NULL,
    "content" JSONB NOT NULL,
    "engine" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_precomputed_result_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ai_precomputed_result_kundliId_idx" ON "ai_precomputed_result"("kundliId");

-- CreateIndex
CREATE UNIQUE INDEX "ai_precomputed_result_kundliId_kind_variant_key" ON "ai_precomputed_result"("kundliId", "kind", "variant");

-- AddForeignKey
ALTER TABLE "ai_precomputed_result" ADD CONSTRAINT "ai_precomputed_result_kundliId_fkey" FOREIGN KEY ("kundliId") REFERENCES "kundlis"("id") ON DELETE CASCADE ON UPDATE CASCADE;
