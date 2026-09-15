-- CreateTable
CREATE TABLE "credit_packs" (
    "id" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "credits" INTEGER NOT NULL,
    "bonus" INTEGER NOT NULL DEFAULT 0,
    "priceInRupees" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "credit_packs_pkey" PRIMARY KEY ("id")
);

-- SeedData: the 3 packs from the old hardcoded catalog
-- (backend/app/ai_quota_config.py CREDIT_PACKS), keeping their legacy ids
-- as PKs (the id doubles as the payment reference_id) and identical values,
-- so existing in-flight payments resolve and behavior is unchanged until an
-- admin edits a pack.
INSERT INTO "credit_packs" ("id", "label", "credits", "bonus", "priceInRupees", "active", "createdAt", "updatedAt")
VALUES
    ('pack-500', '500 credits', 500, 0, 1000, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('pack-1000', '1000 credits + 10% bonus', 1000, 100, 2000, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('pack-5000', '5000 credits + 20% bonus', 5000, 1000, 7000, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
