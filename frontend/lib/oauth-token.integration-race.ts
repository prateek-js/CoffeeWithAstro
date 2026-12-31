/** Opt-in disposable-PostgreSQL interleaving proof for Task 4. */
import assert from "node:assert/strict";
import test from "node:test";

import { prisma } from "@/lib/prisma";
import { setIntegrationDisabled } from "@/lib/integration-accounts";
import { hashToken } from "@/lib/oauth";
import { exchangeAuthorizationCode, rotateRefreshToken } from "@/lib/oauth-token";

const TEST_DATABASE_URL = "postgresql://postgres:postgres@127.0.0.1:55432/cwa_partner_test";
const INTEGRATION_ID = "task4-race-integration";
const ACTOR_ID = "task4-race-actor";
const CLIENT_ID = "task4-race-client";
const OTHER_CLIENT_ID = "task4-race-other-client";
const GRANT_ID = "task4-race-grant";
const OTHER_GRANT_ID = "task4-race-other-grant";
const CODE_ID = "task4-race-code";
const CODE = "task4-race-authorization-code";
const REDIRECT_URI = "https://client.example.invalid/callback";
const VERIFIER = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
const CHALLENGE = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM";
const ADVISORY_LOCK_KEY = 862901;

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

async function cleanup() {
  await prisma.$executeRawUnsafe(
    "DROP TRIGGER IF EXISTS task4_pause_grant_resurrection ON agent_grants",
  );
  await prisma.$executeRawUnsafe(
    "DROP FUNCTION IF EXISTS task4_pause_grant_resurrection()",
  );
  await prisma.integrationAuditEvent.deleteMany({
    where: { integrationUserId: INTEGRATION_ID },
  });
  await prisma.user.deleteMany({ where: { id: INTEGRATION_ID } });
  await prisma.oauthClient.deleteMany({
    where: { id: { in: [CLIENT_ID, OTHER_CLIENT_ID] } },
  });
}

async function waitFor(condition: () => Promise<boolean>) {
  for (let attempt = 0; attempt < 300; attempt += 1) {
    if (await condition()) return;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error("Timed out waiting for the PostgreSQL interleaving");
}

test(
  "owner-check → disable → exchange continuation → re-enable leaves every old grant revoked",
  {
    skip: process.env.TEST_PARTNER_DATABASE_URL !== TEST_DATABASE_URL,
    timeout: 30_000,
  },
  async () => {
    assert.equal(process.env.DATABASE_URL, TEST_DATABASE_URL);
    process.env.AGENT_TOKEN_SECRET = "task4-postgresql-agent-token-secret";
    await cleanup();
    const lockHolderRelease = deferred();
    const lockAcquired = deferred();
    let lockHolder: Promise<unknown> | undefined;
    let exchangePromise: ReturnType<typeof exchangeAuthorizationCode> | undefined;
    let disablePromise: Promise<void> | undefined;
    let disableSettled = false;
    let disableError: unknown;

    try {
      await prisma.user.create({
        data: {
          id: INTEGRATION_ID,
          email: "task4-race@example.invalid",
          integrationLogin: "task4_race",
          accountKind: "INTEGRATION",
          disabledAt: null,
        },
      });
      await prisma.oauthClient.createMany({
        data: [
          { id: CLIENT_ID, name: "Task 4 race client", redirectUris: [REDIRECT_URI] },
          { id: OTHER_CLIENT_ID, name: "Task 4 old client", redirectUris: [REDIRECT_URI] },
        ],
      });
      await prisma.agentGrant.createMany({
        data: [
          {
            id: GRANT_ID,
            userId: INTEGRATION_ID,
            clientId: CLIENT_ID,
            scopes: "charts:write",
            revokedAt: new Date("2026-12-28T00:00:00.000Z"),
          },
          {
            id: OTHER_GRANT_ID,
            userId: INTEGRATION_ID,
            clientId: OTHER_CLIENT_ID,
            scopes: "charts:read",
            revokedAt: null,
          },
        ],
      });
      await prisma.oauthAuthCode.create({
        data: {
          id: CODE_ID,
          codeHash: hashToken(CODE),
          clientId: CLIENT_ID,
          userId: INTEGRATION_ID,
          redirectUri: REDIRECT_URI,
          scope: "charts:write",
          codeChallenge: CHALLENGE,
          expiresAt: new Date(Date.now() + 60_000),
        },
      });
      await prisma.$executeRawUnsafe(`
        CREATE FUNCTION task4_pause_grant_resurrection()
        RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
          IF NEW."userId" = '${INTEGRATION_ID}'
            AND OLD."revokedAt" IS NOT NULL
            AND NEW."revokedAt" IS NULL THEN
            PERFORM pg_advisory_xact_lock(${ADVISORY_LOCK_KEY});
          END IF;
          RETURN NEW;
        END;
        $$
      `);
      await prisma.$executeRawUnsafe(`
        CREATE TRIGGER task4_pause_grant_resurrection
        BEFORE UPDATE ON agent_grants
        FOR EACH ROW EXECUTE FUNCTION task4_pause_grant_resurrection()
      `);

      lockHolder = prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(${ADVISORY_LOCK_KEY})`;
        lockAcquired.resolve();
        await lockHolderRelease.promise;
      }, { timeout: 20_000 });
      await lockAcquired.promise;

      exchangePromise = exchangeAuthorizationCode({
        grantType: "authorization_code",
        code: CODE,
        redirectUri: REDIRECT_URI,
        clientId: CLIENT_ID,
        codeVerifier: VERIFIER,
      });
      await waitFor(async () => {
        const rows = await prisma.$queryRaw<Array<{ waiting: boolean }>>`
          SELECT EXISTS (
            SELECT 1 FROM pg_stat_activity
            WHERE datname = current_database()
              AND pid <> pg_backend_pid()
              AND wait_event = 'advisory'
          ) AS waiting
        `;
        return rows[0]?.waiting === true;
      });

      disablePromise = setIntegrationDisabled(ACTOR_ID, INTEGRATION_ID, true)
        .catch((error: unknown) => {
          disableError = error;
          throw error;
        })
        .finally(() => {
          disableSettled = true;
        });
      await waitFor(async () => {
        if (disableSettled) return true;
        const rows = await prisma.$queryRaw<Array<{ waiting: boolean }>>`
          SELECT EXISTS (
            SELECT 1 FROM pg_stat_activity
            WHERE datname = current_database()
              AND pid <> pg_backend_pid()
              AND wait_event_type = 'Lock'
              AND query ILIKE '%UPDATE%users%'
          ) AS waiting
        `;
        return rows[0]?.waiting === true;
      });
      lockHolderRelease.resolve();

      const exchangeResult = await exchangePromise;
      await disablePromise;
      if (disableError) throw disableError;
      await lockHolder;
      await setIntegrationDisabled(ACTOR_ID, INTEGRATION_ID, false);

      assert.equal(exchangeResult.ok, true);
      const grants = await prisma.agentGrant.findMany({
        where: { id: { in: [GRANT_ID, OTHER_GRANT_ID] } },
        select: { id: true, revokedAt: true },
      });
      assert.equal(grants.length, 2);
      assert.ok(grants.every((grant) => grant.revokedAt !== null));

      const storedRefresh = await prisma.oauthRefreshToken.findFirst({
        where: { grantId: GRANT_ID },
        select: { revokedAt: true },
      });
      assert.ok(storedRefresh);
      const rotation = await rotateRefreshToken({
        grantType: "refresh_token",
        refreshToken: exchangeResult.issuance.refresh_token,
        clientId: CLIENT_ID,
      });
      assert.equal(rotation.ok, false);
      assert.equal(!rotation.ok && rotation.error.code, "invalid_grant");
    } finally {
      lockHolderRelease.resolve();
      await Promise.allSettled(
        [lockHolder, exchangePromise, disablePromise].filter(
          (promise): promise is Promise<unknown> => promise !== undefined,
        ),
      );
      await cleanup();
      await prisma.$disconnect();
    }
  },
);

test(
  "consumed authorization-code replay returns invalid_grant and revokes the grant",
  {
    skip: process.env.TEST_PARTNER_DATABASE_URL !== TEST_DATABASE_URL,
    timeout: 30_000,
  },
  async () => {
    assert.equal(process.env.DATABASE_URL, TEST_DATABASE_URL);
    process.env.AGENT_TOKEN_SECRET = "task4-postgresql-agent-token-secret";
    const integrationId = "task4-replay-owner-20261231";
    const clientId = "task4-replay-client-20261231";
    const codeId = "task4-replay-code-20261231";
    const rawCode = "task4-replay-code-value-not-a-production-credential";

    async function cleanupReplayFixture() {
      await prisma.user.deleteMany({ where: { id: integrationId } });
      await prisma.oauthClient.deleteMany({ where: { id: clientId } });
    }

    try {
      await cleanupReplayFixture();
      await prisma.user.create({
        data: {
          id: integrationId,
          email: "task4-replay@example.invalid",
          name: "Synthetic OAuth replay test",
          accountKind: "INTEGRATION",
          disabledAt: null,
          role: "USER",
        },
      });
      await prisma.oauthClient.create({
        data: {
          id: clientId,
          name: "Synthetic OAuth replay client",
          redirectUris: [REDIRECT_URI],
        },
      });
      await prisma.oauthAuthCode.create({
        data: {
          id: codeId,
          codeHash: hashToken(rawCode),
          clientId,
          userId: integrationId,
          redirectUri: REDIRECT_URI,
          scope: "charts:read",
          codeChallenge: CHALLENGE,
          expiresAt: new Date(Date.now() + 60_000),
        },
      });

      const input = {
        grantType: "authorization_code",
        code: rawCode,
        redirectUri: REDIRECT_URI,
        clientId,
        codeVerifier: VERIFIER,
      };
      const initial = await exchangeAuthorizationCode(input);
      assert.equal(initial.ok, true);

      const replay = await exchangeAuthorizationCode(input);

      assert.deepEqual(replay, {
        ok: false,
        error: {
          code: "invalid_grant",
          description: "Authorization code was already used.",
          status: 400,
        },
      });
      const grant = await prisma.agentGrant.findUnique({
        where: { userId_clientId: { userId: integrationId, clientId } },
        select: { id: true, revokedAt: true },
      });
      assert.ok(grant);
      assert.ok(grant.revokedAt);
      const refresh = await prisma.oauthRefreshToken.findFirst({
        where: { grantId: grant.id },
        select: { revokedAt: true },
      });
      assert.ok(refresh);
      assert.ok(refresh.revokedAt);
    } finally {
      await cleanupReplayFixture();
      await prisma.$disconnect();
    }
  },
);

test(
  "replaced refresh-token replay returns invalid_grant and revokes the grant",
  {
    skip: process.env.TEST_PARTNER_DATABASE_URL !== TEST_DATABASE_URL,
    timeout: 30_000,
  },
  async () => {
    assert.equal(process.env.DATABASE_URL, TEST_DATABASE_URL);
    process.env.AGENT_TOKEN_SECRET = "task4-postgresql-agent-token-secret";
    const integrationId = "task4-refresh-replay-owner-20261231";
    const clientId = "task4-refresh-replay-client-20261231";
    const rawCode = "task4-refresh-replay-code-not-a-production-credential";

    async function cleanupRefreshFixture() {
      await prisma.user.deleteMany({ where: { id: integrationId } });
      await prisma.oauthClient.deleteMany({ where: { id: clientId } });
    }

    try {
      await cleanupRefreshFixture();
      await prisma.user.create({
        data: {
          id: integrationId,
          email: "task4-refresh-replay@example.invalid",
          name: "Synthetic refresh replay test",
          accountKind: "INTEGRATION",
          disabledAt: null,
          role: "USER",
        },
      });
      await prisma.oauthClient.create({
        data: {
          id: clientId,
          name: "Synthetic refresh replay client",
          redirectUris: [REDIRECT_URI],
        },
      });
      await prisma.oauthAuthCode.create({
        data: {
          codeHash: hashToken(rawCode),
          clientId,
          userId: integrationId,
          redirectUri: REDIRECT_URI,
          scope: "charts:read",
          codeChallenge: CHALLENGE,
          expiresAt: new Date(Date.now() + 60_000),
        },
      });
      const initial = await exchangeAuthorizationCode({
        grantType: "authorization_code",
        code: rawCode,
        redirectUri: REDIRECT_URI,
        clientId,
        codeVerifier: VERIFIER,
      });
      assert.equal(initial.ok, true);
      const rotated = await rotateRefreshToken({
        grantType: "refresh_token",
        refreshToken: initial.issuance.refresh_token,
        clientId,
      });
      assert.equal(rotated.ok, true);

      const replay = await rotateRefreshToken({
        grantType: "refresh_token",
        refreshToken: initial.issuance.refresh_token,
        clientId,
      });

      assert.deepEqual(replay, {
        ok: false,
        error: {
          code: "invalid_grant",
          description: "Refresh token has already been used; the grant has been revoked.",
          status: 400,
        },
      });
      const grant = await prisma.agentGrant.findUnique({
        where: { userId_clientId: { userId: integrationId, clientId } },
        select: { id: true, revokedAt: true },
      });
      assert.ok(grant);
      assert.ok(grant.revokedAt);
      const currentRefresh = await prisma.oauthRefreshToken.findFirst({
        where: { grantId: grant.id, revokedAt: null },
        select: { id: true },
      });
      assert.equal(currentRefresh, null);
    } finally {
      await cleanupRefreshFixture();
      await prisma.$disconnect();
    }
  },
);
