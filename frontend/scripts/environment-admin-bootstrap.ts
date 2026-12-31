import "dotenv/config";

import { EnvironmentOperatorBootstrapError, ensureEnvironmentOperator } from "@/lib/environment-operator";
import {
  EnvironmentOperatorConfigurationError,
  readEnvironmentOperatorConfig,
} from "@/lib/operator-environment";
import { getRequiredPrismaClient } from "@/lib/prisma";

async function main(): Promise<void> {
  if (!process.env.DATABASE_URL) {
    process.stdout.write("[admin-env] No database URL; skipping environment bootstrap.\n");
    return;
  }
  try {
    readEnvironmentOperatorConfig();
  } catch (error) {
    if (error instanceof EnvironmentOperatorConfigurationError) {
      process.stderr.write(
        `[admin-env] Environment operator configuration failed: ${error.configurationIssue}.\n`,
      );
      process.exitCode = 1;
      return;
    }
    throw error;
  }
  const db = getRequiredPrismaClient();
  let bootstrapError: unknown;
  try {
    const initialized = await ensureEnvironmentOperator({ db });
    process.stdout.write(initialized
      ? "[admin-env] Environment operator is ready.\n"
      : "[admin-env] No environment operator configured; skipping.\n");
  } catch (error) {
    bootstrapError = error;
    throw error;
  } finally {
    // This CLI owns its dedicated process, unlike the long-lived Next server.
    // Preserve a primary bootstrap error if cleanup also fails. A disconnect
    // failure after an otherwise successful bootstrap must still fail the CLI.
    try {
      await db.$disconnect();
    } catch (disconnectError) {
      if (bootstrapError === undefined) throw disconnectError;
    }
  }
}

void main().catch((error: unknown) => {
  if (error instanceof EnvironmentOperatorBootstrapError) {
    process.stderr.write(`[admin-env] Environment operator bootstrap failed: ${error.bootstrapIssue}.\n`);
  } else {
    process.stderr.write("[admin-env] Could not verify environment operator configuration.\n");
  }
  process.exitCode = 1;
});
