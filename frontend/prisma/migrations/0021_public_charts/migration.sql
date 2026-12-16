-- AlterTable
ALTER TABLE "kundlis" ADD COLUMN     "momentOperationKey" TEXT,
ADD COLUMN     "publicationGeneration" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "public_charts" (
    "id" TEXT NOT NULL,
    "kundliId" TEXT NOT NULL,
    "publishedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "captionVersion" INTEGER NOT NULL,
    "birthYear" INTEGER NOT NULL,
    "placeCity" TEXT NOT NULL,
    "ascSignIndex" INTEGER NOT NULL,
    "moonSignIndex" INTEGER NOT NULL,
    "moonNakshatraIndex" INTEGER NOT NULL,
    "birthMahadashaLord" TEXT NOT NULL,
    "planets" JSONB NOT NULL,
    "placementKeys" TEXT[],

    CONSTRAINT "public_charts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public_chart_events" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kundliId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "captionVersion" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "public_chart_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "research_view_logs" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "publicChartId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "research_view_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "public_charts_kundliId_key" ON "public_charts"("kundliId");

-- CreateIndex
CREATE INDEX "public_charts_ascSignIndex_idx" ON "public_charts"("ascSignIndex");

-- CreateIndex
CREATE INDEX "public_charts_moonSignIndex_idx" ON "public_charts"("moonSignIndex");

-- CreateIndex
CREATE INDEX "public_charts_moonNakshatraIndex_idx" ON "public_charts"("moonNakshatraIndex");

-- CreateIndex
CREATE INDEX "public_charts_birthMahadashaLord_idx" ON "public_charts"("birthMahadashaLord");

-- CreateIndex
CREATE INDEX "public_charts_placementKeys_idx" ON "public_charts" USING GIN ("placementKeys");

-- CreateIndex
CREATE INDEX "public_chart_events_createdAt_idx" ON "public_chart_events"("createdAt");

-- CreateIndex
CREATE INDEX "research_view_logs_userId_createdAt_idx" ON "research_view_logs"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "kundlis_userId_momentOperationKey_key" ON "kundlis"("userId", "momentOperationKey");

-- AddForeignKey
ALTER TABLE "public_charts" ADD CONSTRAINT "public_charts_kundliId_fkey" FOREIGN KEY ("kundliId") REFERENCES "kundlis"("id") ON DELETE CASCADE ON UPDATE CASCADE;
