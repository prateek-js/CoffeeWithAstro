/** Opt-in real-PostgreSQL proof for namespace, concurrency, and live-lock pruning. */
import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import test from "node:test";

import { Prisma, PrismaClient } from "@/app/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import {
  clearCredentialLoginThrottle,
  isCredentialLoginThrottled,
  pruneExpiredCredentialLoginThrottles,
  recordCredentialLoginFailure,
  type CredentialThrottleRequest,
  type LoginThrottleDb,
} from "./credential-login-throttle";
import { safeLoginIdentity, trustedIntegrationNetworkKey } from "./integration-login-throttle";

const REQUIRED_URL = "postgresql://postgres:postgres@127.0.0.1:55432/cwa_operator_test_20261230";
const ENABLED = process.env.TEST_OPERATOR_DATABASE_URL === REQUIRED_URL;
const SECRET = "task82-local-real-throttle-secret";
const BASE = new Date(Date.now() + 60_000);
const LOCK_SECONDS = 2;

if (ENABLED) {
  process.env.INTEGRATION_LOGIN_THROTTLE_SECRET = SECRET;
  process.env.INTEGRATION_LOGIN_FAILURE_LIMIT = "4";
  process.env.INTEGRATION_NETWORK_FAILURE_LIMIT = "2";
  process.env.INTEGRATION_LOGIN_LOCKOUT_SECONDS = String(LOCK_SECONDS);
  process.env.INTEGRATION_NETWORK_LOCKOUT_SECONDS = String(LOCK_SECONDS);
}

function key(namespace: string, domain: string, identity: string): string {
  return createHmac("sha256", SECRET).update(`${namespace}:${domain}:${identity}`).digest("hex");
}

function request(namespace: "integration-login:v1" | "admin-login:v1", canonicalLogin: string, networkKey?: string): CredentialThrottleRequest {
  return { namespace, identity: { kind: "named", canonicalLogin }, networkKey };
}

function client(): PrismaClient {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: REQUIRED_URL }) });
}

async function rows(db: LoginThrottleDb, keys: string[]): Promise<Array<{ key: string; failureCount: number; lockedUntil: Date | null }>> {
  if (keys.length === 0) return [];
  return db.$queryRaw<Array<{ key: string; failureCount: number; lockedUntil: Date | null }>>`
    SELECT key, "failureCount", "lockedUntil" FROM integration_login_throttles WHERE key IN (${Prisma.join(keys)})
  `;
}

async function cleanup(db: PrismaClient, keys: string[]): Promise<void> {
  if (keys.length > 0) {
    await db.$executeRaw`DELETE FROM integration_login_throttles WHERE key IN (${Prisma.join(keys)})`;
  }
}

async function seed(db: PrismaClient, keyValue: string, expiresAt: Date, lockedUntil: Date) {
  await db.$executeRaw`
    INSERT INTO integration_login_throttles
      (key, "failureCount", "windowStartedAt", "lockedUntil", "expiresAt", "updatedAt")
    VALUES (${keyValue}, 1, ${BASE}, ${lockedUntil}, ${expiresAt}, ${BASE})
  `;
}

test("atomic failures retain independent active locks for the admin namespace", {
  skip: !ENABLED, timeout: 60_000,
}, async () => {
  const operator = `qa-op-${randomUUID().replaceAll("-", "")}`;
  const operatorReq = request("admin-login:v1", operator);
  const legacyReq = request("integration-login:v1", safeLoginIdentity(operator));
  const expectedKey = key("admin-login:v1", "login", operator);
  const legacyKey = key("integration-login:v1", "login", operator);
  const first = client();
  const second = client();
  try {
    await Promise.all(Array.from({ length: 8 }, (_, index) =>
      recordCredentialLoginFailure(index % 2 === 0 ? first : second, operatorReq, BASE),
    ));
    const actual = await rows(first, [expectedKey]);
    assert.equal(actual.length, 1);
    assert.equal(actual[0].failureCount, 8);
    assert.equal(actual[0].lockedUntil?.toISOString(), new Date(BASE.getTime() + LOCK_SECONDS * 1000).toISOString());
    assert.equal(await isCredentialLoginThrottled(second, operatorReq, new Date(BASE.getTime() + 1000)), true);
    assert.equal(await isCredentialLoginThrottled(second, legacyReq, BASE), false);
    await recordCredentialLoginFailure(second, legacyReq, BASE);
    await clearCredentialLoginThrottle(first, operatorReq);
    assert.deepEqual(await rows(first, [expectedKey]), []);
    assert.equal((await rows(first, [legacyKey])).length, 1);
  } finally {
    await cleanup(first, [expectedKey, legacyKey]);
    await Promise.all([first.$disconnect(), second.$disconnect()]);
  }
});

test("unknown logins share a bounded row and active locks survive pruning", {
  skip: !ENABLED, timeout: 60_000,
}, async () => {
  const unknownReq: CredentialThrottleRequest = { namespace: "admin-login:v1", identity: { kind: "unknown" } };
  const adminKey = key("admin-login:v1", "login", "__unknown__");
  const legacyKey = key("integration-login:v1", "login", "unrelated-active-operator");
  const first = client();
  const second = client();
  try {
    await Promise.all(Array.from({ length: 20 }, (_, index) =>
      recordCredentialLoginFailure(index % 2 === 0 ? first : second, unknownReq, BASE),
    ));
    assert.deepEqual((await rows(first, [adminKey])).map((row) => row.failureCount), [20]);
    await first.$executeRaw`
      UPDATE integration_login_throttles
      SET "expiresAt" = ${new Date(BASE.getTime() + 1000)},
          "lockedUntil" = ${new Date(BASE.getTime() + 60_000)}
      WHERE key = ${adminKey}
    `;
    await seed(second, legacyKey, new Date(BASE.getTime() + 1000), new Date(BASE.getTime() + 60_000));
    await pruneExpiredCredentialLoginThrottles(first, new Date(BASE.getTime() + 2000));
    assert.equal((await rows(second, [adminKey, legacyKey])).length, 2);
    assert.equal(await isCredentialLoginThrottled(second, unknownReq, new Date(BASE.getTime() + 2000)), true);
    await pruneExpiredCredentialLoginThrottles(first, new Date(BASE.getTime() + 61_000));
    assert.deepEqual(await rows(second, [adminKey, legacyKey]), []);
  } finally {
    await cleanup(first, [adminKey, legacyKey]);
    await Promise.all([first.$disconnect(), second.$disconnect()]);
  }
});

test("trusted network derivation and clearing retain legacy behavior", {
  skip: !ENABLED, timeout: 60_000,
}, async () => {
  delete process.env.INTEGRATION_AUTH_TRUST_PROXY;
  const probe = new Request("https://example.invalid", { headers: { "x-forwarded-for": "198.51.100.1, 203.0.113.99" } });
  assert.equal(trustedIntegrationNetworkKey(probe), undefined);
  process.env.INTEGRATION_AUTH_TRUST_PROXY = "true";
  assert.equal(trustedIntegrationNetworkKey(probe), "203.0.113.99");
  delete process.env.INTEGRATION_AUTH_TRUST_PROXY;
  const operator = `qa-op-${randomUUID().replaceAll("-", "")}`;
  const req = request("admin-login:v1", operator, "203.0.113.99");
  const peerReq = request("integration-login:v1", operator, "203.0.113.99");
  const keys = [
    key("admin-login:v1", "login", operator), key("admin-login:v1", "network", "203.0.113.99"),
    key("integration-login:v1", "login", operator), key("integration-login:v1", "network", "203.0.113.99"),
  ];
  const first = client();
  try {
    await recordCredentialLoginFailure(first, req, BASE);
    await recordCredentialLoginFailure(first, peerReq, BASE);
    assert.equal((await rows(first, keys)).length, 4);
    await clearCredentialLoginThrottle(first, req);
    assert.equal((await rows(first, keys)).length, 2);
    assert.deepEqual(await rows(first, keys.slice(0, 2)), []);
  } finally {
    await cleanup(first, keys);
    await first.$disconnect();
  }
});
