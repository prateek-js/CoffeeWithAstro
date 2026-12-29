/** Opt-in real-PostgreSQL shared throttle and independent-instance proof. */
import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import test from "node:test";
import { hash } from "bcryptjs";

import { Prisma, PrismaClient } from "@/app/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { resetIntegrationPassword, verifyIntegrationCredentials } from "./integration-accounts";
import { prisma } from "./prisma";

const REQUIRED_URL = "postgresql://postgres:postgres@127.0.0.1:55432/cwa_partner_verify_20261229";
const ENABLED = process.env.TEST_PARTNER_DATABASE_URL === REQUIRED_URL;
const DATABASE_URL = process.env.DATABASE_URL;
const SECRET = "task77-local-login-throttle-secret-only";
const ACTOR_ID = `task77_actor_${randomUUID()}`;
const BASE = new Date(Date.now() + 60_000);
const LOCK_SECONDS = 2;

if (ENABLED) {
  process.env.INTEGRATION_LOGIN_THROTTLE_SECRET = SECRET;
  process.env.INTEGRATION_LOGIN_FAILURE_LIMIT = "4";
  process.env.INTEGRATION_LOGIN_LOCKOUT_SECONDS = String(LOCK_SECONDS);
  process.env.INTEGRATION_NETWORK_FAILURE_LIMIT = "2";
}

function throttleKey(domain: "login" | "network", value: string) {
  return createHmac("sha256", SECRET)
    .update(`integration-login:v1:${domain}:${value}`)
    .digest("hex");
}

async function cleanup(loginNames: string[], networkNames: string[] = []) {
  const keys = [
    ...loginNames.map((login) => throttleKey("login", login)),
    ...networkNames.map((network) => throttleKey("network", network)),
  ];
  if (keys.length > 0) {
    await prisma.$executeRaw`DELETE FROM integration_login_throttles WHERE key IN (${Prisma.join(keys)})`;
  }
  await prisma.user.deleteMany({ where: { id: { startsWith: "task77_throttle_" } } });
  await prisma.user.deleteMany({ where: { id: ACTOR_ID } });
}

async function createIntegration(login: string, passwordHash: string) {
  const id = `task77_throttle_${randomUUID()}`;
  await prisma.user.create({
    data: {
      id, email: `${id}@example.invalid`, integrationLogin: login,
      accountKind: "INTEGRATION", credentialsVersion: 0, passwordHash, role: "USER",
    },
  });
  return id;
}

function independentClient() {
  assert.equal(DATABASE_URL, REQUIRED_URL);
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: REQUIRED_URL }) });
}

test("atomic failures lock across independent instances for a bounded duration, then expire", {
  skip: !ENABLED, timeout: 60_000,
}, async () => {
  const login = `race_${randomUUID().replaceAll("-", "")}`;
  const id = await createIntegration(login, await hash("correct-password", 12));
  const first = independentClient();
  const second = independentClient();
  try {
    const attempts = await Promise.all(Array.from({ length: 8 }, (_, index) =>
      verifyIntegrationCredentials(login, "wrong-password", {
        db: index % 2 === 0 ? first : second, now: BASE,
      }),
    ));
    assert.deepEqual(attempts, Array(8).fill(null));
    const rows = await prisma.$queryRaw<Array<{ failureCount: number; lockedUntil: Date | null }>>`
      SELECT "failureCount", "lockedUntil" FROM integration_login_throttles WHERE key = ${throttleKey("login", login)}
    `;
    assert.equal(rows.length, 1);
    assert.ok(rows[0].failureCount >= 4);
    assert.equal(rows[0].failureCount, 8);
    assert.equal(rows[0].lockedUntil?.toISOString(), new Date(BASE.getTime() + LOCK_SECONDS * 1000).toISOString());
    assert.equal(await verifyIntegrationCredentials(login, "correct-password", {
      now: new Date(BASE.getTime() + 1000),
    }), null);
    assert.deepEqual(await verifyIntegrationCredentials(login, "correct-password", {
      now: new Date(BASE.getTime() + 3000),
    }), { id, credentialsVersion: 0 });
    assert.deepEqual(await prisma.$queryRaw<Array<{ key: string }>>`
      SELECT key FROM integration_login_throttles WHERE key = ${throttleKey("login", login)}
    `, []);
  } finally {
    await Promise.all([first.$disconnect(), second.$disconnect()]);
    await cleanup([login]);
  }
});

test("success and password reset clear only the integration login throttle", {
  skip: !ENABLED, timeout: 60_000,
}, async () => {
  const login = `reset_${randomUUID().replaceAll("-", "")}`;
  const otherLogin = `other_${randomUUID().replaceAll("-", "")}`;
  const id = await createIntegration(login, await hash("correct-password", 12));
  await createIntegration(otherLogin, await hash("other-password", 12));
  try {
    await verifyIntegrationCredentials(login, "wrong-password", { now: BASE });
    await verifyIntegrationCredentials(otherLogin, "wrong-password", { now: BASE });
    assert.deepEqual(await verifyIntegrationCredentials(login, "correct-password", { now: BASE }), { id, credentialsVersion: 0 });
    assert.deepEqual(await prisma.$queryRaw`SELECT key FROM integration_login_throttles WHERE key = ${throttleKey("login", login)}`, []);
    assert.equal((await prisma.$queryRaw<Array<unknown>>`SELECT key FROM integration_login_throttles WHERE key = ${throttleKey("login", otherLogin)}`).length, 1);
    await verifyIntegrationCredentials(login, "wrong-password", { now: BASE });
    const reset = await resetIntegrationPassword(ACTOR_ID, id);
    assert.deepEqual(await prisma.$queryRaw`SELECT key FROM integration_login_throttles WHERE key = ${throttleKey("login", login)}`, []);
    assert.deepEqual(await verifyIntegrationCredentials(login, reset.temporaryPassword, { now: BASE }), { id, credentialsVersion: 1 });
  } finally {
    await cleanup([login, otherLogin]);
  }
});

test("network throttling stores only hashes and remains a generic failure", {
  skip: !ENABLED, timeout: 60_000,
}, async () => {
  const login = `network_${randomUUID().replaceAll("-", "")}`;
  const network = "203.0.113.77";
  await createIntegration(login, await hash("correct-password", 12));
  try {
    await verifyIntegrationCredentials(login, "wrong-password", { now: BASE, networkKey: network });
    await verifyIntegrationCredentials(login, "wrong-password", { now: BASE, networkKey: network });
    assert.equal(await verifyIntegrationCredentials(login, "correct-password", { now: BASE, networkKey: network }), null);
    const keys = [throttleKey("login", login), throttleKey("network", network)];
    const rows = await prisma.$queryRaw<Array<{ key: string }>>`
      SELECT key FROM integration_login_throttles WHERE key IN (${Prisma.join(keys)})
    `;
    assert.deepEqual(rows.map((row) => row.key).sort(), keys.sort());
    assert.ok(!JSON.stringify(rows).includes(login));
    assert.ok(!JSON.stringify(rows).includes(network));
  } finally {
    await cleanup([login], [network]);
  }
});

test("disabled, personal, and unknown integrations remain generic null failures", {
  skip: !ENABLED, timeout: 30_000,
}, async () => {
  const login = `disabled_${randomUUID().replaceAll("-", "")}`;
  const id = await createIntegration(login, await hash("correct-password", 12));
  const personal = `personal_${randomUUID().replaceAll("-", "")}`;
  await prisma.user.create({ data: { email: `${personal}@example.invalid`, integrationLogin: personal, passwordHash: await hash("correct-password", 12), accountKind: "PERSONAL" } });
  await prisma.user.update({ where: { id }, data: { disabledAt: BASE } });
  try {
    assert.equal(await verifyIntegrationCredentials(login, "correct-password", { now: BASE }), null);
    assert.equal(await verifyIntegrationCredentials(personal, "correct-password", { now: BASE }), null);
    assert.equal(await verifyIntegrationCredentials("unknown_valid", "correct-password", { now: BASE }), null);
  } finally {
    await prisma.user.deleteMany({ where: { integrationLogin: personal } });
    await cleanup([login, personal, "unknown_valid", "__unknown__"]);
  }
});

test("randomized unknown logins have bounded cardinality and cannot lock a real integration", {
  skip: !ENABLED, timeout: 60_000,
}, async () => {
  const knownLogin = `known_${randomUUID().replaceAll("-", "")}`;
  const id = await createIntegration(knownLogin, await hash("correct-password", 12));
  const randomNames = Array.from({ length: 10 }, () => `unknown_${randomUUID().replaceAll("-", "")}`);
  const network = "198.51.100.44";
  try {
    await verifyIntegrationCredentials(knownLogin, "wrong-password", { now: BASE });
    for (const randomName of randomNames) {
      await verifyIntegrationCredentials(randomName, "wrong-password", { now: BASE, networkKey: network });
    }
    // A global unknown bucket and the trusted-network bucket are the only
    // unknown-identity rows; a real login's bucket can never be selected by
    // an attacker-chosen unknown string.
    assert.deepEqual(await verifyIntegrationCredentials(knownLogin, "correct-password", { now: BASE }), {
      id, credentialsVersion: 0,
    });
    const rows = await prisma.$queryRaw<Array<{ key: string }>>`
      SELECT key FROM integration_login_throttles
      WHERE key IN (${Prisma.join([
        throttleKey("login", knownLogin),
        throttleKey("login", "__unknown__"),
        throttleKey("network", network),
        ...randomNames.map((name) => throttleKey("login", name)),
      ])})
    `;
    assert.deepEqual(rows.map((row) => row.key).sort(), [
      throttleKey("login", "__unknown__"), throttleKey("network", network),
    ].sort());
  } finally {
    await cleanup([knownLogin, "__unknown__", ...randomNames], [network]);
  }
});

test("verification prunes expired rows from an unrelated login before authenticating", {
  skip: !ENABLED, timeout: 30_000,
}, async () => {
  const expiredLogin = `expired_${randomUUID().replaceAll("-", "")}`;
  const goodLogin = `unrelated_${randomUUID().replaceAll("-", "")}`;
  const goodId = await createIntegration(goodLogin, await hash("correct-password", 12));
  await createIntegration(expiredLogin, await hash("old-password", 12));
  try {
    await verifyIntegrationCredentials(expiredLogin, "wrong-password", { now: BASE });
    const expiredKey = throttleKey("login", expiredLogin);
    assert.equal((await prisma.$queryRaw<Array<unknown>>`
      SELECT key FROM integration_login_throttles WHERE key = ${expiredKey}
    `).length, 1);
    assert.deepEqual(await verifyIntegrationCredentials(goodLogin, "correct-password", {
      now: new Date(BASE.getTime() + 16 * 60 * 1000),
    }), { id: goodId, credentialsVersion: 0 });
    assert.deepEqual(await prisma.$queryRaw`
      SELECT key FROM integration_login_throttles WHERE key = ${expiredKey}
    `, []);
    assert.deepEqual(await prisma.$queryRaw`SELECT key FROM integration_login_throttles`, []);
  } finally {
    await cleanup([expiredLogin, goodLogin]);
  }
});

test("expired-window rows cannot bypass a live lock, then prune after lock and nonlocked expiry", {
  skip: !ENABLED, timeout: 30_000,
}, async () => {
  const lockedLogin = `live_lock_${randomUUID().replaceAll("-", "")}`;
  const nonlockedLogin = `expired_open_${randomUUID().replaceAll("-", "")}`;
  const unrelatedLogin = `pruning_actor_${randomUUID().replaceAll("-", "")}`;
  await createIntegration(lockedLogin, await hash("correct-password", 12));
  await createIntegration(nonlockedLogin, await hash("correct-password", 12));
  const unrelatedId = await createIntegration(unrelatedLogin, await hash("correct-password", 12));
  const lockedKey = throttleKey("login", lockedLogin);
  const nonlockedKey = throttleKey("login", nonlockedLogin);
  const windowStart = BASE;
  const windowExpiry = new Date(BASE.getTime() + 60_000);
  const liveLock = new Date(BASE.getTime() + 20 * 60_000);
  const duringLock = new Date(BASE.getTime() + 2 * 60_000);
  const afterLock = new Date(BASE.getTime() + 21 * 60_000);
  try {
    await prisma.$executeRaw`
      INSERT INTO integration_login_throttles
        (key, "failureCount", "windowStartedAt", "lockedUntil", "expiresAt", "updatedAt")
      VALUES (${lockedKey}, 4, ${windowStart}, ${liveLock}, ${windowExpiry}, ${windowStart})
    `;
    await prisma.$executeRaw`
      INSERT INTO integration_login_throttles
        (key, "failureCount", "windowStartedAt", "lockedUntil", "expiresAt", "updatedAt")
      VALUES (${nonlockedKey}, 1, ${windowStart}, NULL, ${windowExpiry}, ${windowStart})
    `;

    // The window is expired but the lock is not: pruning must retain this row,
    // and even correct credentials cannot use a deleted row to bypass it.
    assert.equal(await verifyIntegrationCredentials(lockedLogin, "correct-password", { now: duringLock }), null);
    assert.equal((await prisma.$queryRaw<Array<unknown>>`
      SELECT key FROM integration_login_throttles WHERE key = ${lockedKey} AND "lockedUntil" > ${duringLock}
    `).length, 1);
    assert.deepEqual(await prisma.$queryRaw`
      SELECT key FROM integration_login_throttles WHERE key = ${nonlockedKey}
    `, []);

    // A different account drives the later prune, so deletion of the old lock
    // cannot be attributed to that account's own successful reset/clear path.
    assert.deepEqual(await verifyIntegrationCredentials(unrelatedLogin, "correct-password", { now: afterLock }), {
      id: unrelatedId, credentialsVersion: 0,
    });
    assert.deepEqual(await prisma.$queryRaw`
      SELECT key FROM integration_login_throttles WHERE key IN (${Prisma.join([lockedKey, nonlockedKey])})
    `, []);
    assert.deepEqual(await prisma.$queryRaw`SELECT key FROM integration_login_throttles`, []);
  } finally {
    await cleanup([lockedLogin, nonlockedLogin, unrelatedLogin]);
  }
});

test.after(async () => {
  if (ENABLED) await prisma.$disconnect();
});
