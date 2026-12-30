/** Opt-in real-PostgreSQL operator provisioning, race, and rollback proof. */
import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import test from "node:test";
import { compare } from "bcryptjs";

import { Prisma, PrismaClient } from "@/app/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import {
  listOperatorAudit,
  listOperators,
  provisionOperator,
  resetOperatorPassword,
  setOperatorDisabled,
} from "./operator-accounts";
import { recordIntegrationLoginFailure } from "./integration-login-throttle";
import { recordCredentialLoginFailure } from "./credential-login-throttle";

const REQUIRED_URL = "postgresql://postgres:postgres@127.0.0.1:55432/cwa_operator_test_20261230";
const ENABLED = process.env.TEST_OPERATOR_DATABASE_URL === REQUIRED_URL;
const THROTTLE_SECRET = "task82-local-operator-throttle-secret";

if (ENABLED) process.env.INTEGRATION_LOGIN_THROTTLE_SECRET = THROTTLE_SECRET;

function client() {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: REQUIRED_URL }) });
}

async function seedActor(db: PrismaClient, id: string, accountKind: "PERSONAL" | "INTEGRATION" = "PERSONAL") {
  await db.user.create({
    data: {
      id, email: `${id}@fixture.invalid`, role: accountKind === "PERSONAL" ? "ADMIN" : "USER",
      accountKind, integrationLogin: accountKind === "INTEGRATION" ? id : null,
    },
  });
}

async function withFixture(run: (first: PrismaClient, second: PrismaClient, prefix: string) => Promise<void>) {
  assert.ok(ENABLED);
  const first = client();
  const second = client();
  const prefix = `task82_${randomUUID().replaceAll("-", "")}`;
  try {
    await seedActor(first, `${prefix}_admin_a`);
    await seedActor(first, `${prefix}_admin_b`);
    await run(first, second, prefix);
  } finally {
    try {
      await first.operatorAuditEvent.deleteMany({ where: { actorUserId: { startsWith: prefix } } });
      await first.user.deleteMany({ where: { id: { startsWith: prefix } } });
      await first.user.deleteMany({ where: { operatorLogin: { startsWith: prefix } } });
    } finally {
      await Promise.all([first.$disconnect(), second.$disconnect()]);
    }
  }
}

function throttleKey(namespace: string, domain: string, identity: string) {
  return createHmac("sha256", THROTTLE_SECRET).update(`${namespace}:${domain}:${identity}`).digest("hex");
}

async function throttleRows(db: PrismaClient, keys: string[]) {
  return db.$queryRaw<Array<{ key: string }>>`
    SELECT key FROM integration_login_throttles WHERE key IN (${Prisma.join(keys)})
  `;
}

test("two actors racing a canonical login create one operator, one secret and one audit", {
  skip: !ENABLED, timeout: 90_000,
}, async () => {
  await withFixture(async (first, second, prefix) => {
    const login = `${prefix}_unique`;
    const attempts = await Promise.allSettled([
      provisionOperator(`${prefix}_admin_a`, { login: ` ${login} `, displayName: "QA Operator A" }, { db: first }),
      provisionOperator(`${prefix}_admin_b`, { login: login.toUpperCase(), displayName: "QA Operator B" }, { db: second }),
    ]);
    const succeeded = attempts.filter((result) => result.status === "fulfilled");
    const lost = attempts.filter((result) => result.status === "rejected");
    assert.equal(succeeded.length, 1);
    assert.equal(lost.length, 1);
    assert.equal(lost[0].status, "rejected");
    assert.equal(lost[0].reason.code, "login_taken");
    const credential = succeeded[0].status === "fulfilled" ? succeeded[0].value.temporaryPassword : "";
    assert.match(credential, /^[A-Za-z0-9_-]{43}$/);
    assert.equal(JSON.stringify(lost[0].status === "rejected" ? lost[0].reason : {}).includes(credential), false);
    const stored = await first.user.findUnique({ where: { operatorLogin: login } });
    assert.equal(stored?.role, "ADMIN");
    assert.equal(stored?.accountKind, "ADMIN_OPERATOR");
    assert.match(stored?.operatorPasswordHash ?? "", /^\$2[aby]\$12\$/);
    assert.equal(await compare(credential, stored?.operatorPasswordHash ?? ""), true);
    const audits = await first.operatorAuditEvent.findMany({ where: { targetOperatorId: stored?.id } });
    assert.equal(audits.length, 1);
    assert.equal(audits[0].action, "operator.provisioned");
    const listed = await listOperators({ db: first });
    const found = listed.find((operator) => operator.id === stored?.id);
    assert.ok(found);
    assert.equal(JSON.stringify(found).includes(credential), false);
    assert.equal("operatorPasswordHash" in found, false);
    assert.equal("operatorCredentialsVersion" in found, false);
  });
});

test("reset, disable and re-enable preserve safe audit and unrelated accounts", {
  skip: !ENABLED, timeout: 90_000,
}, async () => {
  await withFixture(async (first, second, prefix) => {
    const actor = `${prefix}_admin_a`;
    const created = await provisionOperator(actor, { login: `${prefix}_lifecycle` }, { db: first });
    const integrationId = `${prefix}_integration`;
    await seedActor(first, integrationId, "INTEGRATION");
    const before = await first.user.findUnique({ where: { id: integrationId } });
    const moment = new Date(Date.now() + 120_000);
    await recordCredentialLoginFailure(first, {
      namespace: "admin-login:v1", identity: { kind: "named", canonicalLogin: created.login },
    }, moment);
    await recordIntegrationLoginFailure(first, created.login, moment);
    const keys = [
      throttleKey("admin-login:v1", "login", created.login),
      throttleKey("integration-login:v1", "login", created.login),
    ];
    assert.equal((await throttleRows(first, keys)).length, 2);
    const reset = await resetOperatorPassword(`${prefix}_admin_b`, created.id, { db: second });
    assert.notEqual(reset.temporaryPassword, created.temporaryPassword);
    const row = await first.user.findUnique({ where: { id: created.id } });
    assert.equal(row?.operatorCredentialsVersion, 1);
    assert.equal(await compare(reset.temporaryPassword, row?.operatorPasswordHash ?? ""), true);
    assert.equal(await compare(created.temporaryPassword, row?.operatorPasswordHash ?? ""), false);
    assert.equal((await throttleRows(first, [keys[0]])).length, 0);
    assert.equal((await throttleRows(first, [keys[1]])).length, 1);

    await setOperatorDisabled(actor, created.id, true, { db: first });
    const disabled = await first.user.findUnique({ where: { id: created.id } });
    assert.equal(disabled?.operatorCredentialsVersion, 2);
    assert.ok(disabled?.operatorDisabledAt);
    await setOperatorDisabled(`${prefix}_admin_b`, created.id, false, { db: second });
    const reenabled = await first.user.findUnique({ where: { id: created.id } });
    assert.equal(reenabled?.operatorDisabledAt, null);
    assert.equal(reenabled?.operatorCredentialsVersion, 2);
    assert.equal(await compare(reset.temporaryPassword, reenabled?.operatorPasswordHash ?? ""), true);

    await assert.rejects(
      setOperatorDisabled(actor, integrationId, true, { db: first }),
      (error: unknown) => {
        assert.equal((error as { code?: unknown }).code, "operator_not_found");
        assert.equal((error as { status?: unknown }).status, 404);
        return true;
      },
    );
    const integrationAfter = await first.user.findUnique({ where: { id: integrationId } });
    assert.equal(integrationAfter?.disabledAt, before?.disabledAt);
    assert.equal(integrationAfter?.role, before?.role);
    assert.equal(integrationAfter?.accountKind, before?.accountKind);
    assert.equal(integrationAfter?.passwordHash, before?.passwordHash);
    const history = await listOperatorAudit(created.id, { db: first });
    assert.deepEqual(history.map((event) => event.action), [
      "operator.enabled", "operator.disabled", "operator.password_reset", "operator.provisioned",
    ], JSON.stringify(history.map((event) => [event.action, event.createdAt.toISOString()])));
    assert.equal(JSON.stringify(history).includes(reset.temporaryPassword), false);
    assert.equal(JSON.stringify(history).includes(created.temporaryPassword), false);
    assert.equal(await first.agentGrant.count({ where: { userId: created.id } }), 0);
  });
});

test("an audit failure rolls back both the operator identity and generated credential delivery", {
  skip: !ENABLED, timeout: 90_000,
}, async () => {
  await withFixture(async (first, second, prefix) => {
    const suffix = prefix.replaceAll("_", "");
    const functionName = `task82_fail_audit_${suffix}`;
    const triggerName = `task82_audit_guard_${suffix}`;
    await first.$executeRawUnsafe(`
      CREATE FUNCTION ${functionName}() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'test-only audit failure'; END;
      $$;
      CREATE TRIGGER ${triggerName} BEFORE INSERT ON operator_audit_events
      FOR EACH STATEMENT EXECUTE FUNCTION ${functionName}();
    `);
    try {
      await assert.rejects(
        provisionOperator(`${prefix}_admin_a`, { login: `${prefix}_rollback` }, { db: first }),
        (error: unknown) => {
          assert.equal(typeof error, "object");
          assert.equal((error as { code?: unknown }).code, "operator_unavailable");
          return true;
        },
      );
      assert.equal(await first.user.count({ where: { operatorLogin: `${prefix}_rollback` } }), 0);
      assert.equal(await first.operatorAuditEvent.count({ where: { actorUserId: `${prefix}_admin_a` } }), 0);
    } finally {
      await second.$executeRawUnsafe(`
        DROP TRIGGER IF EXISTS ${triggerName} ON operator_audit_events;
        DROP FUNCTION IF EXISTS ${functionName}();
      `);
    }
  });
});
