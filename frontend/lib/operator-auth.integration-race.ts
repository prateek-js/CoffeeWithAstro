/** Opt-in real-PostgreSQL standalone operator authentication lifecycle. */
import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import test from "node:test";

import { PrismaClient, Prisma } from "@/app/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { provisionOperator, resetOperatorPassword, setOperatorDisabled } from "./operator-accounts";
import { getOperatorPrincipal, verifyOperatorCredentials } from "./operator-auth";
import { createAdminUiSessionToken } from "./admin-ui-session";

const REQUIRED_URL = "postgresql://postgres:postgres@127.0.0.1:55432/cwa_operator_test_20261230";
const ENABLED = process.env.TEST_OPERATOR_DATABASE_URL === REQUIRED_URL;
const SECRET = "task82-operator-auth-race-secret";
const MOMENT = new Date(Date.now() + 120_000);
process.env.ADMIN_UI_SESSION_SECRET = "task82-admin-cookie-signer-secret";
process.env.AUTH_SECRET = "task82-backend-auth-signer-secret";
process.env.INTEGRATION_LOGIN_THROTTLE_SECRET = SECRET;

function client() {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: REQUIRED_URL }) });
}

function throttleKey(namespace: string, identity: string) {
  return createHmac("sha256", SECRET).update(`${namespace}:login:${identity}`).digest("hex");
}

test("a standalone operator logs in without Google and never reuses disabled or reset sessions", {
  skip: !ENABLED, timeout: 90_000,
}, async () => {
  const first = client();
  const second = client();
  const prefix = `task82_${randomUUID().replaceAll("-", "")}`;
  const actorA = `${prefix}_admin_a`;
  const actorB = `${prefix}_admin_b`;
  const login = `${prefix}_operator`;
  try {
    await first.user.createMany({
      data: [actorA, actorB].map((id) => ({ id, email: `${id}@legacy.invalid`, role: "ADMIN", accountKind: "PERSONAL" })),
    });
    const created = await provisionOperator(actorA, { login }, { db: first });
    assert.equal(await verifyOperatorCredentials(login, "wrong-candidate-password", { db: first, now: MOMENT }), null);
    const authenticated = await verifyOperatorCredentials(login, created.temporaryPassword, { db: first, now: MOMENT });
    assert.ok(authenticated);
    const originalCookie = await createAdminUiSessionToken(authenticated);
    const originalAccess = await getOperatorPrincipal({ cookieToken: originalCookie, db: first });
    assert.equal(originalAccess.status, "authorized");
    if (originalAccess.status === "authorized") assert.equal(originalAccess.principal.id, created.id);

    const rotated = await resetOperatorPassword(actorA, created.id, { db: second });
    assert.equal(await verifyOperatorCredentials(login, created.temporaryPassword, { db: first, now: MOMENT }), null);
    assert.equal((await getOperatorPrincipal({ cookieToken: originalCookie, db: second })).status, "unauthenticated");
    const fresh = await verifyOperatorCredentials(login, rotated.temporaryPassword, { db: second, now: MOMENT });
    assert.equal(fresh?.credentialsVersion, 1);
    const freshCookie = await createAdminUiSessionToken(fresh!);
    assert.equal((await getOperatorPrincipal({ cookieToken: freshCookie, db: second })).status, "authorized");

    await setOperatorDisabled(actorA, created.id, true, { db: first });
    assert.equal((await getOperatorPrincipal({ cookieToken: freshCookie, db: first })).status, "unauthenticated");
    assert.equal(await verifyOperatorCredentials(login, rotated.temporaryPassword, { db: second, now: MOMENT }), null);
    await setOperatorDisabled(actorB, created.id, false, { db: second });
    assert.equal((await getOperatorPrincipal({ cookieToken: freshCookie, db: first })).status, "unauthenticated");
    const current = await verifyOperatorCredentials(login, rotated.temporaryPassword, { db: second, now: MOMENT });
    assert.equal(current?.credentialsVersion, 2);
    const currentCookie = await createAdminUiSessionToken(current!);
    assert.equal((await getOperatorPrincipal({ cookieToken: currentCookie, db: first })).status, "authorized");

    const unknownKey = throttleKey("admin-login:v1", "__unknown__");
    const valueAtStart = await first.$queryRaw<Array<{ failureCount: number }>>`
      SELECT "failureCount" FROM integration_login_throttles WHERE key = ${unknownKey}
    `;
    assert.equal(valueAtStart.length, 1);
    const beforeCount = valueAtStart[0].failureCount;
    const beforeRows = await first.integrationLoginThrottle.count();
    process.env.INTEGRATION_LOGIN_FAILURE_LIMIT = "2";
    await first.$queryRaw`
      UPDATE integration_login_throttles
      SET "failureCount" = 1, "lockedUntil" = NULL,
          "expiresAt" = ${new Date(MOMENT.getTime() + 900_000)}
      WHERE key = ${unknownKey}
    `;
    await assert.rejects(
      verifyOperatorCredentials(`${prefix}_absent_first`, "wrong", { db: first, now: MOMENT }),
      (error: unknown) => (error as { code?: string }).code === "throttled",
    );
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const candidate = `${prefix}_unknown_${attempt}`;
      await assert.rejects(
        verifyOperatorCredentials(candidate, "wrong", { db: second, now: MOMENT }),
        (error: unknown) => (error as { code?: string }).code === "throttled",
      );
    }
    const valuesAfter = await first.$queryRaw<Array<{ failureCount: number }>>`
      SELECT "failureCount" FROM integration_login_throttles WHERE key = ${unknownKey}
    `;
    assert.equal(valuesAfter[0].failureCount, 2);
    assert.equal(await first.integrationLoginThrottle.count(), beforeRows);
    assert.equal(created.temporaryPassword.length, 43);
    const allowed = await verifyOperatorCredentials(login, rotated.temporaryPassword, { db: first, now: MOMENT });
    assert.equal(allowed?.credentialsVersion, 2);
    assert.equal(beforeCount, 1);

    await setOperatorDisabled(actorA, created.id, true, { db: first });
    const disabled = await first.user.findUnique({ where: { id: created.id }, select: { operatorDisabledAt: true, operatorCredentialsVersion: true } });
    assert.ok(disabled?.operatorDisabledAt);
    assert.equal((await getOperatorPrincipal({ cookieToken: currentCookie, db: first })).status, "unauthenticated");
    const history = await first.operatorAuditEvent.findMany({ where: { targetOperatorId: created.id } });
    assert.ok(history.length >= 4);
    assert.equal(history.some((event) => event.action === "operator.password_reset"), true);
    assert.equal(history.some((event) => event.action === "operator.disabled"), true);
    const expired = new Date(MOMENT.getTime() + 900_001);
    assert.equal(await verifyOperatorCredentials(login, rotated.temporaryPassword, { db: first, now: expired }), null);
  } finally {
    const adminKey = throttleKey("admin-login:v1", login);
    const unknownKey = throttleKey("admin-login:v1", "__unknown__");
    await first.$executeRaw`DELETE FROM integration_login_throttles WHERE key IN (${Prisma.join([adminKey, unknownKey])})`;
    await first.operatorAuditEvent.deleteMany({ where: { actorUserId: { startsWith: prefix } } });
    await first.user.deleteMany({ where: { id: { startsWith: prefix } } });
    await first.user.deleteMany({ where: { operatorLogin: { startsWith: prefix } } });
    await Promise.all([first.$disconnect(), second.$disconnect()]);
  }
});
