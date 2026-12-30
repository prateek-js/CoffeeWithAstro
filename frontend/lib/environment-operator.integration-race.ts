import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import test from "node:test";
import { compare } from "bcryptjs";

import { PrismaClient } from "@/app/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { ensureEnvironmentOperator } from "./environment-operator";
import { ENVIRONMENT_OPERATOR_EMAIL } from "./operator-types";

export const ENV_TEST_DATABASE_URL = "postgresql://postgres:postgres@127.0.0.1:55432/cwa_operator_test_environment_admin_v1";
const LOGIN = "environment.race";
const PASSWORD_ONE = "local-environment-race-password-one";
const PASSWORD_TWO = "local-environment-race-password-two";

function database(): PrismaClient {
  const raw = process.env.TEST_ENVIRONMENT_DATABASE_URL;
  if (raw !== ENV_TEST_DATABASE_URL) throw new Error("Refusing a non-disposable or unconfigured environment database");
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: raw }) });
}

function configure(version: string, password: string): void {
  process.env.ADMIN_OPERATOR_LOGIN = LOGIN;
  process.env.ADMIN_OPERATOR_PASSWORD = password;
  process.env.ADMIN_OPERATOR_CREDENTIALS_VERSION = version;
  process.env.ADMIN_UI_USERNAME = "different.legacy.admin";
}

type Snapshot = { id: string; version: number; hash: string; audits: number };
async function snapshot(db: PrismaClient): Promise<Snapshot | null> {
  const rows = await db.user.findMany({
    where: { email: ENVIRONMENT_OPERATOR_EMAIL },
    select: { id: true, operatorCredentialsVersion: true, operatorPasswordHash: true },
  });
  assert.ok(rows.length <= 1);
  if (rows.length === 0) return null;
  const audits = await db.$queryRaw<Array<{ count: bigint }>>`
    SELECT COUNT(*) AS count FROM operator_audit_events WHERE "targetOperatorId" = ${rows[0].id}
  `;
  return { id: rows[0].id, version: rows[0].operatorCredentialsVersion, hash: rows[0].operatorPasswordHash ?? "", audits: Number(audits[0]?.count || 0) };
}

async function auditNames(db: PrismaClient, id: string): Promise<string[]> {
  const rows = await db.$queryRaw<Array<{ action: string }>>`
    SELECT action FROM operator_audit_events WHERE "targetOperatorId" = ${id} ORDER BY "createdAt", "id"
  `;
  return rows.map((row) => row.action);
}

test("environment bootstrap rolls back identity/audit mutations and serializes first initialization", async (t) => {
  const first = database();
  const second = database();
  t.after(async () => { await Promise.all([first.$disconnect(), second.$disconnect()]); });
  await first.$executeRaw`CREATE OR REPLACE FUNCTION cwa_environment_admin_audit_reject() RETURNS trigger AS $body$
    BEGIN RAISE EXCEPTION 'forced audit rollback'; END;
    $body$ LANGUAGE plpgsql`;
  await first.$executeRaw`DROP TRIGGER IF EXISTS cwa_environment_admin_audit ON operator_audit_events`;
  await first.$executeRaw`CREATE TRIGGER cwa_environment_admin_audit BEFORE INSERT ON operator_audit_events
    FOR EACH STATEMENT EXECUTE FUNCTION cwa_environment_admin_audit_reject()`;
  const before = await snapshot(first);
  await first.user.createMany({ data: [
    { id: "race-existing-personal", email: "race-existing-personal@example.invalid", role: "USER", accountKind: "PERSONAL" },
    { id: "race-existing-integration", email: "race-existing-integration@example.invalid", role: "USER", accountKind: "INTEGRATION" },
  ], skipDuplicates: true });
  assert.equal(await first.user.count({ where: { id: { in: ["race-existing-personal", "race-existing-integration"] } } }), 2);
  const preservedBefore = await first.$queryRaw<Array<Record<string, unknown>>>`
    SELECT id, role, "accountKind" FROM users WHERE id IN ('race-existing-personal', 'race-existing-integration') ORDER BY id
  `;
  configure(String((before?.version ?? 0) + 1), PASSWORD_ONE);
  try {
    await assert.rejects(ensureEnvironmentOperator({ db: first }));
  } finally {
    await first.$executeRaw`DROP TRIGGER IF EXISTS cwa_environment_admin_audit ON operator_audit_events`;
  }
  const afterRollback = await snapshot(first);
  assert.equal(afterRollback === null, before === null);
  assert.equal(afterRollback?.id, before?.id);
  assert.equal(afterRollback?.version, before?.version);
  assert.equal(afterRollback?.audits, before?.audits);
  if (before) assert.equal(await compare(PASSWORD_TWO, afterRollback?.hash ?? ""), true);

  configure(String((before?.version ?? 0) + 1), PASSWORD_ONE);
  const results = await Promise.all([
    ensureEnvironmentOperator({ db: first }),
    ensureEnvironmentOperator({ db: second }),
  ]);
  assert.ok(results[0] && results[1]);
  assert.equal(results[0].id, results[1].id);
  const concurrent = await snapshot(first);
  assert.ok(concurrent);
  assert.equal((await first.user.count({ where: { email: ENVIRONMENT_OPERATOR_EMAIL } })), 1);
  assert.equal(concurrent.audits, (before?.audits ?? 0) + 1);
  await ensureEnvironmentOperator({ db: first });
  assert.equal((await snapshot(first))?.audits, concurrent.audits);
  const preservedAfter = await first.$queryRaw<Array<Record<string, unknown>>>`
    SELECT id, role, "accountKind" FROM users WHERE id IN ('race-existing-personal', 'race-existing-integration') ORDER BY id
  `;
  assert.deepEqual(preservedAfter, preservedBefore);
});

test("revision races cannot restore an older credential or repeat an audit", async (t) => {
  const first = database();
  const second = database();
  t.after(async () => { await Promise.all([first.$disconnect(), second.$disconnect()]); });
  const start = await snapshot(first);
  assert.ok(start);
  const authoritySnapshot = await first.$queryRaw<Array<{ role: string; accountKind: string }>>`
    SELECT role, "accountKind" FROM users WHERE id = ${start.id}
  `;
  assert.equal(authoritySnapshot[0].role, "ADMIN");
  assert.equal(authoritySnapshot[0].accountKind, "ADMIN_OPERATOR");
  assert.equal(await first.payment.count(), 0);
  assert.equal(await first.subscription.count(), 0);
  assert.equal(await first.account.count(), 0);
  assert.equal(await first.agentGrant.count(), 0);
  assert.equal(await first.kundli.count(), 0);

  configure(String(start.version), PASSWORD_ONE);
  const lower = ensureEnvironmentOperator({ db: first });
  configure(String(start.version + 1), PASSWORD_TWO);
  const higher = ensureEnvironmentOperator({ db: second });
  const results = await Promise.allSettled([lower, higher]);
  assert.equal(results[1].status, "fulfilled");
  const rotated = await snapshot(first);
  assert.ok(rotated);
  assert.equal(rotated.id, start.id);
  assert.equal(rotated.version, start.version + 1);
  assert.equal(rotated.audits, start.audits + 1);
  assert.equal(await compare(PASSWORD_ONE, rotated.hash), false);
  assert.equal(await compare(PASSWORD_TWO, rotated.hash), true);
  const actions = await auditNames(first, rotated.id);
  assert.ok(actions.includes("operator.environment_initialized"));
  assert.equal(actions.at(-1), "operator.credentials_synchronized");

  configure("1", PASSWORD_ONE);
  await assert.rejects(ensureEnvironmentOperator({ db: first }));
  const afterStale = await snapshot(first);
  assert.equal(afterStale?.version, rotated.version);
  assert.equal(afterStale?.audits, rotated.audits);
  assert.equal(await compare(PASSWORD_TWO, afterStale?.hash ?? ""), true);

  configure(String(rotated.version), "a-different-password-at-the-same-revision");
  await assert.rejects(ensureEnvironmentOperator({ db: first }));
  assert.equal((await snapshot(first))?.version, rotated.version);
  assert.equal((await snapshot(first))?.audits, rotated.audits);
  assert.equal(await compare(PASSWORD_TWO, (await snapshot(first))?.hash ?? ""), true);
});

test("the real bootstrap CLI disconnects after an idempotent successful initialization", async (t) => {
  const db = database();
  t.after(async () => { await db.$disconnect(); });
  const before = await snapshot(db);
  assert.ok(before);
  const result = spawnSync(
    resolve(process.cwd(), "node_modules/.bin/tsx"),
    ["scripts/environment-admin-bootstrap.ts"],
    {
      cwd: process.cwd(), encoding: "utf8", timeout: 10_000,
      env: {
        PATH: process.env.PATH, HOME: process.env.HOME, CI: "1", NODE_ENV: "test",
        DOTENV_CONFIG_PATH: resolve(process.cwd(), "scripts/__missing_test_environment__.env"),
        DATABASE_URL: ENV_TEST_DATABASE_URL,
        ADMIN_OPERATOR_LOGIN: LOGIN,
        ADMIN_OPERATOR_PASSWORD: PASSWORD_TWO,
        ADMIN_OPERATOR_CREDENTIALS_VERSION: String(before.version),
      },
    },
  );
  assert.ifError(result.error);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /\[admin-env\] Environment operator is ready\./);
  assert.equal(`${result.stdout}${result.stderr}`.includes(PASSWORD_TWO), false);
  const after = await snapshot(db);
  assert.deepEqual(after, before);
});
