-- CreateEnum
CREATE TYPE "PlanCadence" AS ENUM ('MONTHLY', 'QUARTERLY', 'YEARLY');

-- CreateEnum
CREATE TYPE "DiscountType" AS ENUM ('PERCENT', 'FIXED_AMOUNT');

-- CreateTable
CREATE TABLE "subscription_plans" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "cadence" "PlanCadence" NOT NULL,
    "durationDays" INTEGER NOT NULL,
    "priceInRupees" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "subscription_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "discount_codes" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "discountType" "DiscountType" NOT NULL,
    "discountValue" INTEGER NOT NULL,
    "maxRedemptions" INTEGER,
    "redeemedCount" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "discount_codes_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "payments" ADD COLUMN "discountCodeId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "subscription_plans_slug_key" ON "subscription_plans"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "discount_codes_code_key" ON "discount_codes"("code");

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_discountCodeId_fkey" FOREIGN KEY ("discountCodeId") REFERENCES "discount_codes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- SeedData: 3 starter subscription plans (monthly/quarterly/yearly)
INSERT INTO "subscription_plans" ("id", "slug", "name", "cadence", "durationDays", "priceInRupees", "active", "createdAt", "updatedAt")
VALUES
    ('plan_seed_monthly', 'monthly', 'Monthly', 'MONTHLY', 30, 499, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('plan_seed_quarterly', 'quarterly', '3-Month', 'QUARTERLY', 90, 1299, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('plan_seed_yearly', 'yearly', 'Yearly', 'YEARLY', 365, 4499, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
