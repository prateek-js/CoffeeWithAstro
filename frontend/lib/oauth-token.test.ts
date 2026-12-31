/**
 * Unit tests for the token endpoint's core logic (lib/oauth-token.ts,
 * TASK-053 Phase 2): authorization_code + PKCE exchange and refresh-token
 * rotation.
 *
 * `@/lib/prisma` is mocked (the same pattern as the mobile-token /
 * mobile-refresh route tests); the agent access token is REAL — minted by
 * lib/agent-token.ts against a test AGENT_TOKEN_SECRET and verified with
 * `jose`, so the claim shape is exercised cryptographically. The mock
 * prisma is a tiny scripted in-memory stand-in wired per test, keeping the
 * call sequences (consume-code, register-refresh, rotate rows) honest.
 */
import { jwtVerify } from "jose";

jest.mock("@/lib/prisma", () => ({
  prisma: {
    user: {
      findUnique: jest.fn(),
    },
    oauthAuthCode: {
      findUnique: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    agentGrant: {
      upsert: jest.fn(),
      updateMany: jest.fn(),
    },
    oauthRefreshToken: {
      findUnique: jest.fn(),
      create: jest.fn(),
      updateMany: jest.fn(),
    },
    $transaction: jest.fn(),
    $queryRaw: jest.fn(),
  },
}));

import { prisma } from "@/lib/prisma";

import {
  ACCESS_TOKEN_TTL_SECONDS,
  exchangeAuthorizationCode,
  rotateRefreshToken,
} from "./oauth-token";

const mockedPrisma = prisma as unknown as {
  user: {
    findUnique: jest.Mock;
  };
  oauthAuthCode: {
    findUnique: jest.Mock;
    update: jest.Mock;
    updateMany: jest.Mock;
  };
  agentGrant: {
    upsert: jest.Mock;
    updateMany: jest.Mock;
  };
  oauthRefreshToken: {
    findUnique: jest.Mock;
    create: jest.Mock;
    updateMany: jest.Mock;
  };
  $transaction: jest.Mock;
  $queryRaw: jest.Mock;
};

/**
 * The default $transaction mock. Supports both shapes the lib uses:
 *  - interactive `prisma.$transaction(async (tx) => ...)`: calls the
 *    callback with a `tx` object that routes to the SAME jest mocks, so
 *    `tx.oauthAuthCode.updateMany(...)` is asserted via
 *    `mockedPrisma.oauthAuthCode.updateMany`.
 *  - array form `prisma.$transaction([p1, p2])`: awaits all promises.
 */
function mockInteractiveTransaction() {
  mockedPrisma.$transaction.mockImplementation(async (arg: unknown) => {
    if (typeof arg === "function") {
      const tx = new Proxy(
        {},
        {
          get: (_target, prop: string) => {
            if (prop === "$queryRaw") return mockedPrisma.$queryRaw;
            const model = (mockedPrisma as unknown as Record<string, Record<string, jest.Mock>>)[prop];
            return model;
          },
        },
      );
      return await (arg as (tx: unknown) => Promise<unknown>)(tx);
    }
    return Promise.all(arg as Promise<unknown>[]);
  });
}

const TEST_AGENT_SECRET = "test-agent-secret-for-oauth-token-tests";
const ORIGINAL_ENV = process.env;

const CLIENT_ID = "client-1";
const USER_ID = "user-1";
const GRANT_ID = "grant-1";
const REDIRECT_URI = "https://claude.ai/callback";
const VERIFIER = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
const CHALLENGE = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM";
const CODE = "raw-authorization-code-value";

interface CodeRow {
  id: string;
  codeHash: string;
  clientId: string;
  userId: string;
  redirectUri: string;
  scope: string;
  codeChallenge: string;
  grantId: string | null;
  expiresAt: Date;
  consumedAt: Date | null;
  client: { id: string; name: string };
}

function codeRow(overrides: Partial<CodeRow> = {}): CodeRow {
  return {
    id: "code-row-1",
    codeHash: "hashed",
    clientId: CLIENT_ID,
    userId: USER_ID,
    redirectUri: REDIRECT_URI,
    scope: "chat charts:read",
    codeChallenge: CHALLENGE,
    grantId: null,
    expiresAt: new Date(Date.now() + 60 * 1000),
    consumedAt: null,
    client: { id: CLIENT_ID, name: "Claude Desktop" },
    ...overrides,
  };
}

interface RefreshRow {
  id: string;
  tokenHash: string;
  grantId: string;
  scope: string;
  expiresAt: Date;
  revokedAt: Date | null;
  grant: { id: string; clientId: string; userId: string; revokedAt: Date | null };
}

function refreshRow(overrides: Partial<RefreshRow> = {}): RefreshRow {
  return {
    id: "refresh-row-1",
    tokenHash: "hashed",
    grantId: GRANT_ID,
    scope: "chat",
    expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    revokedAt: null,
    grant: { id: GRANT_ID, clientId: CLIENT_ID, userId: USER_ID, revokedAt: null },
    ...overrides,
  };
}

async function verifyAgentToken(token: string) {
  const { payload } = await jwtVerify(token, new TextEncoder().encode(TEST_AGENT_SECRET), {
    algorithms: ["HS256"],
    audience: "cwa-agent",
  });
  return payload;
}

describe("exchangeAuthorizationCode", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...ORIGINAL_ENV, AGENT_TOKEN_SECRET: TEST_AGENT_SECRET };
    delete process.env.AUTH_SECRET;
    delete process.env.NEXTAUTH_SECRET;
    mockInteractiveTransaction();
    mockedPrisma.user.findUnique.mockResolvedValue({ accountKind: "PERSONAL", disabledAt: null });
    mockedPrisma.$queryRaw.mockResolvedValue([{ accountKind: "PERSONAL", disabledAt: null }]);
    // Default: the gated consume wins (code not previously used).
    mockedPrisma.oauthAuthCode.updateMany.mockResolvedValue({ count: 1 });
    mockedPrisma.agentGrant.upsert.mockResolvedValue({
      id: GRANT_ID,
      userId: USER_ID,
      clientId: CLIENT_ID,
      scopes: "chat charts:read",
    });
    mockedPrisma.oauthAuthCode.update.mockResolvedValue({});
    mockedPrisma.oauthRefreshToken.create.mockResolvedValue({});
  });

  afterAll(() => {
    process.env = ORIGINAL_ENV;
  });

  const goodInput = () => ({
    grantType: "authorization_code",
    code: CODE,
    redirectUri: REDIRECT_URI,
    clientId: CLIENT_ID,
    codeVerifier: VERIFIER,
  });

  it("issues agent access + refresh tokens for a valid code and consumes it", async () => {
    const row = codeRow();
    mockedPrisma.oauthAuthCode.findUnique.mockResolvedValue(row);

    const result = await exchangeAuthorizationCode(goodInput());

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.issuance.token_type).toBe("Bearer");
    expect(result.issuance.expires_in).toBe(ACCESS_TOKEN_TTL_SECONDS);
    expect(result.issuance.scope).toBe("charts:read chat");
    expect(typeof result.issuance.refresh_token).toBe("string");

    // Access token claims match backend/app/agent_auth.py's shape.
    const payload = await verifyAgentToken(result.issuance.access_token);
    expect(payload.aud).toBe("cwa-agent");
    expect(payload.sub).toBe(USER_ID);
    expect(payload.client_id).toBe(CLIENT_ID);
    expect(payload.grant_id).toBe(GRANT_ID);
    expect(payload.scope).toBe("charts:read chat");

    // Code consumed via the GATED update (single-use, race-safe) with the
    // grant id recorded; the refresh token row is created in the same
    // transaction after the consume wins.
    expect(mockedPrisma.oauthAuthCode.updateMany).toHaveBeenCalledWith({
      where: { id: row.id, consumedAt: null, expiresAt: { gt: expect.any(Date) } },
      data: { consumedAt: expect.any(Date), grantId: GRANT_ID },
    });
    expect(mockedPrisma.oauthRefreshToken.create).toHaveBeenCalledWith({
      data: {
        tokenHash: expect.any(String),
        grantId: GRANT_ID,
        scope: "charts:read chat",
        expiresAt: expect.any(Date),
      },
    });
    // The stored refresh token is a hash, not the raw token.
    const storedHash = mockedPrisma.oauthRefreshToken.create.mock.calls[0][0].data.tokenHash;
    expect(storedHash).not.toBe(result.issuance.refresh_token);
  });

  it("issues an integration-marked token for an enabled integration write grant", async () => {
    mockedPrisma.oauthAuthCode.findUnique.mockResolvedValue(
      codeRow({ scope: "charts:write" }),
    );
    mockedPrisma.user.findUnique.mockResolvedValue({ accountKind: "INTEGRATION", disabledAt: null });
    mockedPrisma.$queryRaw.mockResolvedValue([{ accountKind: "INTEGRATION", disabledAt: null }]);

    const result = await exchangeAuthorizationCode(goodInput());

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const payload = await verifyAgentToken(result.issuance.access_token);
    expect(payload.account_kind).toBe("INTEGRATION");
    expect(payload.scope).toBe("charts:write");
  });

  it("rejects a personal account exchanging a code with a write scope", async () => {
    mockedPrisma.oauthAuthCode.findUnique.mockResolvedValue(
      codeRow({ scope: "charts:write" }),
    );

    const result = await exchangeAuthorizationCode(goodInput());

    expect(result).toMatchObject({ ok: false, error: { code: "invalid_grant" } });
    expect(mockedPrisma.agentGrant.upsert).not.toHaveBeenCalled();
    expect(mockedPrisma.oauthAuthCode.updateMany).not.toHaveBeenCalled();
  });

  it("rejects a disabled integration without consuming its authorization code", async () => {
    mockedPrisma.oauthAuthCode.findUnique.mockResolvedValue(codeRow());
    mockedPrisma.user.findUnique.mockResolvedValue({
      accountKind: "INTEGRATION",
      disabledAt: new Date("2026-12-29T00:00:00.000Z"),
    });
    mockedPrisma.$queryRaw.mockResolvedValue([{
      accountKind: "INTEGRATION",
      disabledAt: new Date("2026-12-29T00:00:00.000Z"),
    }]);

    const result = await exchangeAuthorizationCode(goodInput());

    expect(result).toMatchObject({ ok: false, error: { code: "invalid_grant" } });
    expect(mockedPrisma.agentGrant.upsert).not.toHaveBeenCalled();
    expect(mockedPrisma.oauthAuthCode.updateMany).not.toHaveBeenCalled();
  });

  it("rejects an exchange when the owner has been deleted", async () => {
    mockedPrisma.oauthAuthCode.findUnique.mockResolvedValue(codeRow());
    mockedPrisma.user.findUnique.mockResolvedValue(null);
    mockedPrisma.$queryRaw.mockResolvedValue([]);

    const result = await exchangeAuthorizationCode(goodInput());

    expect(result).toMatchObject({ ok: false, error: { code: "invalid_grant" } });
    expect(mockedPrisma.agentGrant.upsert).not.toHaveBeenCalled();
  });

  it("locks the owner and performs grant upsert, code consume, and refresh creation in one transaction", async () => {
    const order: string[] = [];
    let transactionOpen = false;
    mockedPrisma.$transaction.mockImplementation(async (arg: unknown) => {
      if (typeof arg !== "function") return Promise.all(arg as Promise<unknown>[]);
      transactionOpen = true;
      const tx = new Proxy({}, {
        get: (_target, prop: string) => {
          if (prop === "$queryRaw") return mockedPrisma.$queryRaw;
          return (mockedPrisma as unknown as Record<string, Record<string, jest.Mock>>)[prop];
        },
      });
      try {
        return await (arg as (tx: unknown) => Promise<unknown>)(tx);
      } finally {
        transactionOpen = false;
      }
    });
    mockedPrisma.$queryRaw.mockImplementation(async () => {
      order.push(`owner-lock:${transactionOpen ? "inside" : "outside"}`);
      return [{ accountKind: "PERSONAL", disabledAt: null }];
    });
    mockedPrisma.agentGrant.upsert.mockImplementation(async () => {
      order.push(`grant-upsert:${transactionOpen ? "inside" : "outside"}`);
      return { id: GRANT_ID, userId: USER_ID, clientId: CLIENT_ID, scopes: "chat" };
    });
    mockedPrisma.oauthAuthCode.updateMany.mockImplementation(async () => {
      order.push(`code-consume:${transactionOpen ? "inside" : "outside"}`);
      return { count: 1 };
    });
    mockedPrisma.oauthRefreshToken.create.mockImplementation(async () => {
      order.push(`refresh-create:${transactionOpen ? "inside" : "outside"}`);
      return {};
    });
    mockedPrisma.oauthAuthCode.findUnique.mockResolvedValue(codeRow());

    const result = await exchangeAuthorizationCode(goodInput());

    expect(result.ok).toBe(true);
    expect(order).toEqual([
      "owner-lock:inside",
      "grant-upsert:inside",
      "code-consume:inside",
      "refresh-create:inside",
    ]);
  });

  it("race loser: when the gated consume matches 0 rows, no tokens are returned and the grant is revoked", async () => {
    // Two concurrent exchanges passed the findUnique read; only one can win
    // the gated consume. The loser's updateMany matches 0 rows.
    mockedPrisma.oauthAuthCode.findUnique.mockResolvedValue(codeRow());
    mockedPrisma.oauthAuthCode.updateMany.mockResolvedValue({ count: 0 });

    const result = await exchangeAuthorizationCode(goodInput());

    expect(result).toEqual({
      ok: false,
      error: {
        code: "invalid_grant",
        description: "Authorization code was already used.",
        status: 400,
      },
    });
    // No tokens were issued: the refresh row was never created, and no
    // access token was returned.
    expect(mockedPrisma.oauthRefreshToken.create).not.toHaveBeenCalled();
    // Replay defense: the grant this exchange upserted is revoked along with
    // all of its refresh tokens.
    expect(mockedPrisma.agentGrant.updateMany).toHaveBeenCalledWith({
      where: { id: GRANT_ID },
      data: { revokedAt: expect.any(Date) },
    });
    expect(mockedPrisma.oauthRefreshToken.updateMany).toHaveBeenCalledWith({
      where: { grantId: GRANT_ID },
      data: { revokedAt: expect.any(Date) },
    });
  });

  it("transaction failure rolls everything back and returns server_error with no tokens", async () => {
    mockedPrisma.oauthAuthCode.findUnique.mockResolvedValue(codeRow());
    mockedPrisma.$transaction.mockRejectedValue(new Error("db down"));

    const result = await exchangeAuthorizationCode(goodInput());

    expect(result).toMatchObject({ ok: false, error: { code: "server_error" } });
    expect(mockedPrisma.oauthRefreshToken.create).not.toHaveBeenCalled();
  });

  it("rejects wrong code_verifier (PKCE failure)", async () => {
    mockedPrisma.oauthAuthCode.findUnique.mockResolvedValue(codeRow());
    const result = await exchangeAuthorizationCode({
      ...goodInput(),
      codeVerifier: "yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy",
    });
    expect(result).toEqual({
      ok: false,
      error: { code: "invalid_grant", description: "Invalid authorization code.", status: 400 },
    });
    expect(mockedPrisma.agentGrant.upsert).not.toHaveBeenCalled();
  });

  it("rejects missing/malformed code_verifier before touching the store", async () => {
    for (const verifier of ["", "short", undefined, 42]) {
      const result = await exchangeAuthorizationCode({ ...goodInput(), codeVerifier: verifier });
      expect(result.ok).toBe(false);
    }
    expect(mockedPrisma.oauthAuthCode.findUnique).not.toHaveBeenCalled();
  });

  it("rejects unknown codes", async () => {
    mockedPrisma.oauthAuthCode.findUnique.mockResolvedValue(null);
    const result = await exchangeAuthorizationCode(goodInput());
    expect(result).toMatchObject({ ok: false, error: { code: "invalid_grant" } });
  });

  it("rejects codes belonging to another client", async () => {
    mockedPrisma.oauthAuthCode.findUnique.mockResolvedValue(
      codeRow({ clientId: "client-other", client: { id: "client-other", name: "Other" } }),
    );
    const result = await exchangeAuthorizationCode(goodInput());
    expect(result).toMatchObject({ ok: false, error: { code: "invalid_grant" } });
  });

  it("rejects when redirect_uri differs from the authorize request", async () => {
    mockedPrisma.oauthAuthCode.findUnique.mockResolvedValue(codeRow());
    const result = await exchangeAuthorizationCode({
      ...goodInput(),
      redirectUri: "https://claude.ai/callback/extra",
    });
    expect(result).toMatchObject({ ok: false, error: { code: "invalid_grant" } });
    expect(mockedPrisma.agentGrant.upsert).not.toHaveBeenCalled();
  });

  it("rejects expired codes", async () => {
    mockedPrisma.oauthAuthCode.findUnique.mockResolvedValue(
      codeRow({ expiresAt: new Date(Date.now() - 1000) }),
    );
    const result = await exchangeAuthorizationCode(goodInput());
    expect(result).toMatchObject({ ok: false, error: { code: "invalid_grant" } });
  });

  it("replaying a consumed code revokes the grant it created and its refresh tokens", async () => {
    mockedPrisma.oauthAuthCode.findUnique.mockResolvedValue(
      codeRow({ consumedAt: new Date(Date.now() - 5000), grantId: GRANT_ID }),
    );

    const result = await exchangeAuthorizationCode(goodInput());

    expect(result).toMatchObject({ ok: false, error: { code: "invalid_grant" } });
    expect(mockedPrisma.agentGrant.updateMany).toHaveBeenCalledWith({
      where: { id: GRANT_ID },
      data: { revokedAt: expect.any(Date) },
    });
    expect(mockedPrisma.oauthRefreshToken.updateMany).toHaveBeenCalledWith({
      where: { grantId: GRANT_ID },
      data: { revokedAt: expect.any(Date) },
    });
    expect(mockedPrisma.agentGrant.upsert).not.toHaveBeenCalled();
    expect(mockedPrisma.$transaction).toHaveBeenCalled();
  });

  it("upserts the grant on (userId, clientId): re-consent updates scopes and un-revokes", async () => {
    mockedPrisma.oauthAuthCode.findUnique.mockResolvedValue(codeRow({ scope: "chat" }));

    const result = await exchangeAuthorizationCode(goodInput());

    expect(result.ok).toBe(true);
    expect(mockedPrisma.agentGrant.upsert).toHaveBeenCalledWith({
      where: { userId_clientId: { userId: USER_ID, clientId: CLIENT_ID } },
      create: { userId: USER_ID, clientId: CLIENT_ID, scopes: "chat", revokedAt: null },
      update: { scopes: "chat", revokedAt: null },
    });
  });

  it("rejects wrong grant_type and missing required fields", async () => {
    const wrongType = await exchangeAuthorizationCode({ ...goodInput(), grantType: "password" });
    expect(wrongType).toMatchObject({ ok: false, error: { code: "unsupported_grant_type" } });

    for (const field of ["code", "redirectUri", "clientId"] as const) {
      const result = await exchangeAuthorizationCode({ ...goodInput(), [field]: undefined });
      expect(result).toMatchObject({ ok: false, error: { code: "invalid_request" } });
    }
  });

  it("fails closed when AGENT_TOKEN_SECRET is not configured (no code consumed)", async () => {
    delete process.env.AGENT_TOKEN_SECRET;
    mockedPrisma.oauthAuthCode.findUnique.mockResolvedValue(codeRow());

    const result = await exchangeAuthorizationCode(goodInput());

    expect(result).toMatchObject({ ok: false, error: { code: "server_error" } });
    // The code must NOT have been consumed by a failed mint.
    expect(mockedPrisma.oauthAuthCode.update).not.toHaveBeenCalled();
    expect(mockedPrisma.oauthRefreshToken.create).not.toHaveBeenCalled();
  });
});

describe("rotateRefreshToken", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...ORIGINAL_ENV, AGENT_TOKEN_SECRET: TEST_AGENT_SECRET };
    delete process.env.AUTH_SECRET;
    delete process.env.NEXTAUTH_SECRET;
    mockedPrisma.$transaction.mockImplementation(
      async (operation: (tx: typeof mockedPrisma) => Promise<unknown>) => operation(mockedPrisma),
    );
    mockedPrisma.user.findUnique.mockResolvedValue({ accountKind: "PERSONAL", disabledAt: null });
    mockedPrisma.oauthRefreshToken.create.mockResolvedValue({});
  });

  afterAll(() => {
    process.env = ORIGINAL_ENV;
  });

  const goodInput = () => ({
    grantType: "refresh_token",
    refreshToken: "raw-refresh-token",
    clientId: CLIENT_ID,
  });

  it("rotates: revokes the presented row, mints new access + refresh tokens", async () => {
    const row = refreshRow();
    mockedPrisma.oauthRefreshToken.findUnique.mockResolvedValue(row);
    mockedPrisma.oauthRefreshToken.updateMany.mockResolvedValue({ count: 1 });

    const result = await rotateRefreshToken(goodInput());

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const payload = await verifyAgentToken(result.issuance.access_token);
    expect(payload.grant_id).toBe(GRANT_ID);
    expect(payload.scope).toBe("chat");
    expect(result.issuance.refresh_token).not.toBe("raw-refresh-token");

    // Old row consumed only-while-live; new row registered as a hash.
    expect(mockedPrisma.oauthRefreshToken.updateMany).toHaveBeenCalledWith({
      where: { id: row.id, revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
    const storedHash = mockedPrisma.oauthRefreshToken.create.mock.calls[0][0].data.tokenHash;
    expect(storedHash).not.toBe(result.issuance.refresh_token);
  });

  it("rotates an enabled integration write grant with the integration claim", async () => {
    mockedPrisma.oauthRefreshToken.findUnique.mockResolvedValue(
      refreshRow({ scope: "questions:write" }),
    );
    mockedPrisma.user.findUnique.mockResolvedValue({ accountKind: "INTEGRATION", disabledAt: null });
    mockedPrisma.oauthRefreshToken.updateMany.mockResolvedValue({ count: 1 });

    const result = await rotateRefreshToken(goodInput());

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const payload = await verifyAgentToken(result.issuance.access_token);
    expect(payload.account_kind).toBe("INTEGRATION");
    expect(payload.scope).toBe("questions:write");
  });

  it("rejects personal-account rotation of an altered write grant without consuming the token", async () => {
    mockedPrisma.oauthRefreshToken.findUnique.mockResolvedValue(
      refreshRow({ scope: "charts:delete chat" }),
    );

    const result = await rotateRefreshToken(goodInput());

    expect(result).toMatchObject({ ok: false, error: { code: "invalid_grant" } });
    expect(mockedPrisma.oauthRefreshToken.updateMany).not.toHaveBeenCalled();
    expect(mockedPrisma.oauthRefreshToken.create).not.toHaveBeenCalled();
  });

  it("rejects a disabled integration refresh without consuming the token", async () => {
    mockedPrisma.oauthRefreshToken.findUnique.mockResolvedValue(refreshRow());
    mockedPrisma.user.findUnique.mockResolvedValue({
      accountKind: "INTEGRATION",
      disabledAt: new Date("2026-12-29T00:00:00.000Z"),
    });

    const result = await rotateRefreshToken(goodInput());

    expect(result).toMatchObject({ ok: false, error: { code: "invalid_grant" } });
    expect(mockedPrisma.oauthRefreshToken.updateMany).not.toHaveBeenCalled();
    expect(mockedPrisma.oauthRefreshToken.create).not.toHaveBeenCalled();
  });

  it("reuse of a rotated refresh token revokes the whole grant", async () => {
    const row = refreshRow({ revokedAt: new Date(Date.now() - 1000) });
    mockedPrisma.oauthRefreshToken.findUnique.mockResolvedValue(row);
    mockedPrisma.oauthRefreshToken.updateMany.mockResolvedValue({ count: 0 });

    const result = await rotateRefreshToken(goodInput());

    expect(result).toMatchObject({
      ok: false,
      error: { code: "invalid_grant" },
    });
    if (!result.ok && result.error.code === "invalid_grant") {
      expect(result.error.description).toMatch(/revoked/);
    }
    expect(mockedPrisma.agentGrant.updateMany).toHaveBeenCalledWith({
      where: { id: GRANT_ID },
      data: { revokedAt: expect.any(Date) },
    });
    expect(mockedPrisma.oauthRefreshToken.updateMany).toHaveBeenCalledWith({
      where: { grantId: GRANT_ID },
      data: { revokedAt: expect.any(Date) },
    });
    expect(mockedPrisma.oauthRefreshToken.create).not.toHaveBeenCalled();
  });

  it("rejects a refresh token from a revoked grant without revoking anything else", async () => {
    mockedPrisma.oauthRefreshToken.findUnique.mockResolvedValue(
      refreshRow({ grant: { id: GRANT_ID, clientId: CLIENT_ID, userId: USER_ID, revokedAt: new Date() } }),
    );

    const result = await rotateRefreshToken(goodInput());

    expect(result).toMatchObject({ ok: false, error: { code: "invalid_grant" } });
    expect(mockedPrisma.oauthRefreshToken.updateMany).not.toHaveBeenCalled();
    expect(mockedPrisma.oauthRefreshToken.create).not.toHaveBeenCalled();
  });

  it("rejects expired refresh tokens", async () => {
    mockedPrisma.oauthRefreshToken.findUnique.mockResolvedValue(
      refreshRow({ expiresAt: new Date(Date.now() - 1000) }),
    );
    const result = await rotateRefreshToken(goodInput());
    expect(result).toMatchObject({ ok: false, error: { code: "invalid_grant" } });
    expect(mockedPrisma.oauthRefreshToken.updateMany).not.toHaveBeenCalled();
  });

  it("rejects refresh tokens belonging to another client", async () => {
    mockedPrisma.oauthRefreshToken.findUnique.mockResolvedValue(
      refreshRow({ grant: { id: GRANT_ID, clientId: "other-client", userId: USER_ID, revokedAt: null } }),
    );
    const result = await rotateRefreshToken(goodInput());
    expect(result).toMatchObject({ ok: false, error: { code: "invalid_grant" } });
  });

  it("rejects unknown refresh tokens", async () => {
    mockedPrisma.oauthRefreshToken.findUnique.mockResolvedValue(null);
    const result = await rotateRefreshToken(goodInput());
    expect(result).toMatchObject({ ok: false, error: { code: "invalid_grant" } });
  });

  it("rejects wrong grant_type and missing fields", async () => {
    const wrongType = await rotateRefreshToken({ ...goodInput(), grantType: "client_credentials" });
    expect(wrongType).toMatchObject({ ok: false, error: { code: "unsupported_grant_type" } });

    for (const field of ["refreshToken", "clientId"] as const) {
      const result = await rotateRefreshToken({ ...goodInput(), [field]: undefined });
      expect(result).toMatchObject({ ok: false, error: { code: "invalid_request" } });
    }
  });
});
