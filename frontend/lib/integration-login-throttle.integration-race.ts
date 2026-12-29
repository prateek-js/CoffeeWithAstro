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
    await cleanup([login, personal, "unknown_valid"]);
  }
});

test.after(async () => {
  if (ENABLED) await prisma.$disconnect();
});
