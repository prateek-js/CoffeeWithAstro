import "dotenv/config";

import { ensureEnvironmentOperator } from "@/lib/environment-operator";
import { getRequiredPrismaClient } from "@/lib/prisma";

async function main(): Promise<void> {
  if (!process.env.DATABASE_URL) {
    process.stdout.write("[admin-env] No database URL; skipping environment bootstrap.\n");
    return;
  }
  const db = getRequiredPrismaClient();
  try {
    const initialized = await ensureEnvironmentOperator({ db });
    process.stdout.write(initialized
      ? "[admin-env] Environment operator is ready.\n"
      : "[admin-env] No environment operator configured; skipping.\n");
  } finally {
    // This CLI owns its dedicated process, unlike the long-lived Next server.
    // Close the driver pool so a successful build step can actually exit.
    await db.$disconnect();
  }
}

void main().catch(() => {
  process.stderr.write("[admin-env] Could not verify environment operator configuration.\n");
  process.exitCode = 1;
});
