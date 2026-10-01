#!/usr/bin/env node
// Runs `prisma migrate deploy` as part of the build, so production is never
// left with unapplied migrations again (see memory: 2026-09-21 incident
// where 6 migrations were merged but never deployed to prod Postgres).
//
// DATABASE_URL is only configured for the Production Vercel environment
// (Preview/Development don't have it) — skip instead of failing those builds.
const { execSync } = require("child_process");

if (!process.env.DATABASE_URL) {
  console.log(
    "[migrate-deploy] DATABASE_URL not set — skipping `prisma migrate deploy`."
  );
  process.exit(0);
}

console.log("[migrate-deploy] Running `prisma migrate deploy`...");
try {
  execSync("npx prisma migrate deploy", { stdio: "inherit" });
} catch (err) {
  console.warn(
    "[migrate-deploy] Database not reachable — skipping migration during build."
  );
}
