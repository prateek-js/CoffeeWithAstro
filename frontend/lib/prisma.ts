/**
 * Prisma Client singleton.
 *
 * Prisma 7 requires a driver adapter for all SQL providers, and the generated
 * client lives at `app/generated/prisma` (custom output configured in
 * `prisma/schema.prisma`) rather than the conventional `@prisma/client`
 * package location.
 *
 * The singleton pattern (cached on `globalThis`) avoids exhausting the
 * PostgreSQL connection pool from repeated module reloads during Next.js
 * development (hot reload creates a fresh module scope on every edit).
 */
import { PrismaClient } from "@/app/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL environment variable is not set");
}

const adapter = new PrismaPg({ connectionString });

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

export const prisma = globalForPrisma.prisma ?? new PrismaClient({ adapter });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
