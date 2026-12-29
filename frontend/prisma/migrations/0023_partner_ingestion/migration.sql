-- CreateTable
CREATE TABLE "partner_charts" (
    "id" TEXT NOT NULL,
    "chartRef" TEXT NOT NULL,
    "kundliId" TEXT NOT NULL,
    "integrationUserId" TEXT NOT NULL,
    "consentPolicy" TEXT NOT NULL DEFAULT 'subject_consent',
    "consentPolicyVersion" TEXT NOT NULL,
    "consentPurposes" JSONB NOT NULL,
    "consentAttestedAt" TIMESTAMPTZ(3) NOT NULL,
    "retention" TEXT NOT NULL DEFAULT 'until_deleted',
    "status" TEXT NOT NULL DEFAULT 'PROCESSING',
    "failureCode" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "partner_charts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "partner_questions" (
    "id" TEXT NOT NULL,
    "questionRef" TEXT NOT NULL,
    "chartId" TEXT NOT NULL,
    "questionText" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'RECEIVED',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "partner_questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "partner_submissions" (
    "id" TEXT NOT NULL,
    "integrationUserId" TEXT NOT NULL,
    "chartId" TEXT NOT NULL,
    "operation" TEXT NOT NULL,
    "clientSubmissionKey" VARCHAR(128) NOT NULL,
    "requestFingerprint" CHAR(64) NOT NULL,
    "resourceKind" TEXT NOT NULL,
    "resourceRef" TEXT NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'PROCESSING',
    "attempt" INTEGER NOT NULL DEFAULT 1,
    "leaseExpiresAt" TIMESTAMPTZ(3),
    "response" JSONB,
    "error" JSONB,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "partner_submissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "partner_usage" (
    "key" CHAR(64) NOT NULL,
    "kind" TEXT NOT NULL,
    "windowStart" TIMESTAMPTZ(3) NOT NULL,
    "requestCount" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "partner_usage_pkey" PRIMARY KEY ("key","kind","windowStart")
);

-- CreateIndex
CREATE UNIQUE INDEX "partner_charts_chartRef_key" ON "partner_charts"("chartRef");

-- CreateIndex
CREATE UNIQUE INDEX "partner_charts_kundliId_key" ON "partner_charts"("kundliId");

-- CreateIndex
CREATE INDEX "partner_charts_integrationUserId_idx" ON "partner_charts"("integrationUserId");

-- CreateIndex
CREATE UNIQUE INDEX "partner_questions_questionRef_key" ON "partner_questions"("questionRef");

-- CreateIndex
CREATE INDEX "partner_questions_chartId_idx" ON "partner_questions"("chartId");

-- CreateIndex
CREATE UNIQUE INDEX "partner_submissions_integrationUserId_operation_clientSubmissionKey_key" ON "partner_submissions"("integrationUserId", "operation", "clientSubmissionKey");

-- CreateIndex
CREATE INDEX "partner_submissions_integrationUserId_idx" ON "partner_submissions"("integrationUserId");

-- CreateIndex
CREATE INDEX "partner_submissions_chartId_idx" ON "partner_submissions"("chartId");

-- CreateIndex
CREATE INDEX "partner_usage_expiresAt_idx" ON "partner_usage"("expiresAt");

-- AddForeignKey
ALTER TABLE "partner_charts" ADD CONSTRAINT "partner_charts_integrationUserId_fkey" FOREIGN KEY ("integrationUserId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partner_charts" ADD CONSTRAINT "partner_charts_kundliId_fkey" FOREIGN KEY ("kundliId") REFERENCES "kundlis"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partner_questions" ADD CONSTRAINT "partner_questions_chartId_fkey" FOREIGN KEY ("chartId") REFERENCES "partner_charts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partner_submissions" ADD CONSTRAINT "partner_submissions_integrationUserId_fkey" FOREIGN KEY ("integrationUserId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partner_submissions" ADD CONSTRAINT "partner_submissions_chartId_fkey" FOREIGN KEY ("chartId") REFERENCES "partner_charts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
