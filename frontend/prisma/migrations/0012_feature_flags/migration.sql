-- TASK-039: runtime feature flags.
-- Stores admin OVERRIDES only; the flag registry (lib/feature-flags.ts) owns
-- which flags exist and their defaults, so there is deliberately no seed data
-- and an empty table means "every flag at its default". `mode` is plain TEXT
-- validated app-side (FREE | PREMIUM | DISABLED | HIDDEN).
CREATE TABLE "feature_flags" (
    "key" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "feature_flags_pkey" PRIMARY KEY ("key")
);
