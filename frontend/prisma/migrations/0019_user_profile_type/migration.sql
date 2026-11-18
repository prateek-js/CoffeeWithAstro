-- TASK-055: per-user experience profile.
-- `UserProfile` is which experience the user sees, independent of the ADMIN
-- access Role: ASTROLOGER = the full practitioner dashboard that shipped
-- before TASK-055; GENERAL = the plain-language experience.
--
-- NOT NULL with a server default of 'ASTROLOGER' so the additive migration
-- needs no backfill and every pre-TASK-055 reader keeps deterministic
-- behavior: existing users (including the admin) see no change, while new
-- sign-ups default to GENERAL in `auth.ts`'s createUser/signIn hooks. An
-- ASTROLOGER profile is granted via the admin panel
-- (PATCH /api/admin/users/[id]/profile), never automatically.

-- CreateEnum
CREATE TYPE "UserProfile" AS ENUM ('ASTROLOGER', 'GENERAL');

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "profileType" "UserProfile" NOT NULL DEFAULT 'ASTROLOGER';
