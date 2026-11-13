-- AI response cache (docs/ai-response-cache-design.md). The FastAPI backend
-- stores the raw text of Gemini answers here, keyed by a sha256 of (schema
-- version, model, system prompt, user prompt, scope), and serves repeat
-- requests from it instead of calling the provider. Only the hash is stored,
-- never the prompts. Rows past "expiresAt" are ignored on read and purged
-- opportunistically on write. "userId" is set for per-user scope so deleting
-- an account removes its cached answers; NULL means shared scope.

-- CreateTable
CREATE TABLE "ai_response_cache" (
    "key" TEXT NOT NULL,
    "feature" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "userId" TEXT,
    "model" TEXT NOT NULL,
    "response" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "hitCount" INTEGER NOT NULL DEFAULT 0,
    "lastHitAt" TIMESTAMP(3),

    CONSTRAINT "ai_response_cache_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "ai_response_cache_expiresAt_idx" ON "ai_response_cache"("expiresAt");

-- CreateIndex
CREATE INDEX "ai_response_cache_feature_createdAt_idx" ON "ai_response_cache"("feature", "createdAt");

-- CreateIndex
CREATE INDEX "ai_response_cache_userId_idx" ON "ai_response_cache"("userId");

-- AddForeignKey
ALTER TABLE "ai_response_cache" ADD CONSTRAINT "ai_response_cache_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
