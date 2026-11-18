-- TASK-055 follow-up: admin-editable page audience overrides.
-- Mirrors the feature_flags pattern (TASK-039): the registry in
-- lib/user-profile.ts owns which page keys exist and their default
-- audience; rows here are admin overrides only. `audience` is plain TEXT
-- validated app-side (astrologer | general | both), so a page reclassified
-- in code stops honoring a stale override key automatically. Purely
-- additive — no existing table or row is touched.

-- CreateTable
CREATE TABLE "profile_page_overrides" (
    "key" TEXT NOT NULL,
    "audience" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "profile_page_overrides_pkey" PRIMARY KEY ("key")
);
