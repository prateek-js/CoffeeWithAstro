#!/usr/bin/env node
// Runs `prisma migrate deploy` as part of the build, so production is never
// left with unapplied migrations again (see memory: 2026-09-21 incident
// where 6 migrations were merged but never deployed to prod Postgres).
//
// DATABASE_URL is only configured for the Production Vercel environment
// (Preview/Development don't have it) — skip instead of failing those builds.
//
// Only a connection failure (Prisma P1001/P1002: server unreachable / timed
// out) is skipped. Any other failure — a migration with bad SQL, a failed or
// drifted migration, bad credentials — fails the build, so a broken migration
// can never ship silently behind a green deploy.
const { spawnSync } = require("child_process");

// Reuse the existing build migration wrapper so the ordered commands and
// failure propagation can be exercised without running an entire Next build.
function finishDatabaseStep() {
  const bootstrap = spawnSync("npx", ["tsx", "scripts/environment-admin-bootstrap.ts"], {
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  if (bootstrap.error) {
    process.stderr.write("[migrate-deploy] Could not run the environment bootstrap.\n");
    process.exit(1);
  }
  process.exit(bootstrap.status ?? 1);
}

if (!process.env.DATABASE_URL) {
  console.log(
    "[migrate-deploy] DATABASE_URL not set — skipping `prisma migrate deploy`."
  );
  finishDatabaseStep();
}

console.log("[migrate-deploy] Running `prisma migrate deploy`...");
const result = spawnSync("npx", ["prisma", "migrate", "deploy"], {
  encoding: "utf8",
  shell: process.platform === "win32",
});

const stdout = result.stdout ?? "";
const stderr = result.stderr ?? "";
process.stdout.write(stdout);
process.stderr.write(stderr);

if (result.error) {
  console.error(
    `[migrate-deploy] Could not run prisma: ${result.error.message}`
  );
  process.exit(1);
}

if (result.status === 0) {
  finishDatabaseStep();
}

if (/\bP100[12]\b/.test(stdout + stderr)) {
  console.warn(
    "[migrate-deploy] Database not reachable (P1001/P1002) — skipping migration during build."
  );
  finishDatabaseStep();
}

console.error(
  "[migrate-deploy] `prisma migrate deploy` failed (not a connection error) — failing the build so the migration problem is not hidden."
);
process.exit(result.status ?? 1);
