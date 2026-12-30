import "dotenv/config";

import { ensureEnvironmentOperator } from "@/lib/environment-operator";

async function main(): Promise<void> {
  if (!process.env.DATABASE_URL) {
    process.stdout.write("[admin-env] No database URL; skipping environment bootstrap.\n");
    return;
  }
  const initialized = await ensureEnvironmentOperator();
  process.stdout.write(initialized
    ? "[admin-env] Environment operator is ready.\n"
    : "[admin-env] No environment operator configured; skipping.\n");
}

void main().catch(() => {
  process.stderr.write("[admin-env] Could not verify environment operator configuration.\n");
  process.exitCode = 1;
});
