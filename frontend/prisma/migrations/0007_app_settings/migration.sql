-- CreateTable
CREATE TABLE "app_settings" (
    "id" TEXT NOT NULL DEFAULT 'singleton',
    "maxFreeKundlis" INTEGER NOT NULL DEFAULT 5,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "app_settings_pkey" PRIMARY KEY ("id")
);

-- SeedData: the single settings row. maxFreeKundlis=5 matches the
-- FREE_TIER_KUNDLI_LIMIT constant this table replaces, so behavior is
-- unchanged until an admin edits it via /admin/settings.
INSERT INTO "app_settings" ("id", "maxFreeKundlis", "updatedAt")
VALUES ('singleton', 5, CURRENT_TIMESTAMP);
