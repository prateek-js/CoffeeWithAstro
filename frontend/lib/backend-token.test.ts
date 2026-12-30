/**
 * Unit tests for `getBackendToken`.
 *
 * `@/auth` is mocked so these tests exercise only this helper's own logic
 * (session resolution, claim shaping, expiry) — not a real Auth.js session
 * lookup. Minted tokens are verified with `jose`'s `jwtVerify` directly,
 * mirroring how a consumer (or the FastAPI backend, via `python-jose`)
 * would check them.
 */
import { jwtVerify } from "jose";
import type { Session } from "next-auth";

jest.mock("@/auth", () => ({
  auth: jest.fn(),
}));

import { auth } from "@/auth";

import {
  getBackendToken,
  mintBackendTokenForOperator,
  mintRefreshTokenForUser,
} from "./backend-token";

const mockedAuth = auth as unknown as jest.Mock;

const TEST_SECRET = "test-auth-secret-for-backend-token-tests";

function fakeSession(userId: string, role: string): Session {
  return {
    user: { id: userId, role },
    expires: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  } as unknown as Session;
}

async function verify(token: string) {
  const { payload } = await jwtVerify(
    token,
    new TextEncoder().encode(TEST_SECRET),
    { algorithms: ["HS256"] },
  );
  return payload;
}

describe("getBackendToken", () => {
  const originalSecret = process.env.AUTH_SECRET;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.AUTH_SECRET = TEST_SECRET;
  });

  afterAll(() => {
    process.env.AUTH_SECRET = originalSecret;
  });

  it("mints a token with the session's sub/role claims and a <=5 minute expiry when a session is passed explicitly", async () => {
    const session = fakeSession("user-1", "ADMIN");
    const beforeSeconds = Math.floor(Date.now() / 1000);

    const token = await getBackendToken(session);
    expect(token).not.toBeNull();

    const payload = await verify(token as string);
    expect(payload.sub).toBe("user-1");
    expect(payload.role).toBe("ADMIN");
    expect(mockedAuth).not.toHaveBeenCalled();

    const exp = payload.exp as number;
    const iat = payload.iat as number;
    expect(exp - iat).toBe(5 * 60);
    expect(exp).toBeLessThanOrEqual(beforeSeconds + 5 * 60 + 5); // small clock slack
  });

  it("resolves the session via auth() when no session argument is provided", async () => {
    mockedAuth.mockResolvedValue(fakeSession("user-2", "USER"));

    const token = await getBackendToken();

    expect(mockedAuth).toHaveBeenCalledTimes(1);
    expect(token).not.toBeNull();
    const payload = await verify(token as string);
    expect(payload.sub).toBe("user-2");
    expect(payload.role).toBe("USER");
  });

  it("returns null without calling auth() when an explicit null session is passed", async () => {
    const token = await getBackendToken(null);

    expect(token).toBeNull();
    expect(mockedAuth).not.toHaveBeenCalled();
  });

  it("returns null when auth() resolves no session", async () => {
    mockedAuth.mockResolvedValue(null);

    const token = await getBackendToken();

    expect(token).toBeNull();
  });

  it("returns null when the session has no user id", async () => {
    const session = {
      user: { role: "USER" },
      expires: new Date().toISOString(),
    } as unknown as Session;

    const token = await getBackendToken(session);

    expect(token).toBeNull();
  });

  it("throws a clear error when AUTH_SECRET is not configured", async () => {
    delete process.env.AUTH_SECRET;

    await expect(getBackendToken(fakeSession("user-1", "USER"))).rejects.toThrow(
      /AUTH_SECRET/,
    );
  });

  it("produces a token that backend/app/auth.py's decode_token would accept (interop shape check)", async () => {
    // Mirrors backend/app/auth.py's get_current_user: it requires `sub`
    // and `role` to be present and truthy, verified with HS256 against the
    // shared secret. We can't invoke Python here, but we can assert the
    // exact contract python-jose's jwt.decode(token, secret,
    // algorithms=["HS256"]) depends on: three-part JWS, HS256 header,
    // sub + role claims present.
    const token = await getBackendToken(fakeSession("user-3", "ADMIN"));
    expect(token).not.toBeNull();
    expect((token as string).split(".")).toHaveLength(3);

    const payload = await verify(token as string);
    expect(typeof payload.sub).toBe("string");
    expect(typeof payload.role).toBe("string");
  });
  it("mintRefreshTokenForUser signs a 30-day token with a typ marker and NO role claim (unusable as an access token)", async () => {
    const beforeSeconds = Math.floor(Date.now() / 1000);

    const minted = await mintRefreshTokenForUser("user-1");
    expect(minted.token.split(".")).toHaveLength(3);
    expect(typeof minted.jti).toBe("string");
    expect(minted.jti.length).toBeGreaterThan(0);
    expect(minted.expiresAt).toBeInstanceOf(Date);

    const payload = await verify(minted.token);
    expect(payload.sub).toBe("user-1");
    expect(payload.typ).toBe("mobile-refresh");
    expect(payload.role).toBeUndefined();
    // BUG-005: the registry row key must be the JWT's jti, and expiresAt
    // must match the JWT's real expiry so pruning can't orphan live tokens.
    expect(payload.jti).toBe(minted.jti);
    expect(Math.abs(minted.expiresAt.getTime() / 1000 - (payload.exp as number))).toBeLessThanOrEqual(1);

    const exp = payload.exp as number;
    const iat = payload.iat as number;
    expect(exp - iat).toBe(30 * 24 * 60 * 60);
    expect(exp).toBeLessThanOrEqual(beforeSeconds + 30 * 24 * 60 * 60 + 5); // small clock slack
  });

  it("mintRefreshTokenForUser rejects when AUTH_SECRET is not configured", async () => {
    delete process.env.AUTH_SECRET;

    await expect(mintRefreshTokenForUser("user-1")).rejects.toThrow(/AUTH_SECRET/);
  });
});

describe("managed operator backend tokens", () => {
  const originalSecret = process.env.AUTH_SECRET;
  const legacy = { id: "legacy-user", role: "ADMIN" as const, kind: "LEGACY_GOOGLE" as const, credentialsVersion: null };
  const managed = { id: "operator-1", role: "ADMIN" as const, kind: "MANAGED_OPERATOR" as const, credentialsVersion: 7 };

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.AUTH_SECRET = TEST_SECRET;
  });
  afterAll(() => { process.env.AUTH_SECRET = originalSecret; });

  it("mints operator kind/version claims for exactly five minutes without another Google lookup", async () => {
    const token = await mintBackendTokenForOperator(managed);
    const payload = await verify(token);
    expect(payload).toMatchObject({
      sub: "operator-1", role: "ADMIN", account_kind: "ADMIN_OPERATOR", credentials_version: 7,
    });
    expect((payload.exp ?? 0) - (payload.iat ?? 0)).toBe(5 * 60);
    expect(mockedAuth).not.toHaveBeenCalled();
  });

  it("preserves legacy token claims from the resolved principal, not a coincidental session", async () => {
    mockedAuth.mockResolvedValue(fakeSession("different-session", "ADMIN"));
    const token = await getBackendToken(null, legacy);
    const payload = await verify(token as string);
    expect(payload.sub).toBe("legacy-user");
    expect(payload.role).toBe("ADMIN");
    expect(payload.account_kind).toBeUndefined();
    expect(payload.credentials_version).toBeUndefined();
    expect(mockedAuth).not.toHaveBeenCalled();
  });

  async function invalidTokenOutcome(
    principal: Parameters<typeof mintBackendTokenForOperator>[0],
  ): Promise<string> {
    try {
      await mintBackendTokenForOperator(principal);
      return "issued";
    } catch (error) {
      return error instanceof Error && error.message === "Invalid managed operator backend principal."
        ? "rejected" : "unexpected_error";
    }
  }

  it("rejects an invalid managed credentials version", async () => {
    expect(await invalidTokenOutcome({ ...managed, credentialsVersion: -1 })).toBe("rejected");
  });

  it("requires a positive environment-root version while retaining managed version zero", async () => {
    expect(await invalidTokenOutcome({
      ...managed, kind: "ENVIRONMENT_ADMIN" as const, credentialsVersion: 0,
    })).toBe("rejected");
    const token = await mintBackendTokenForOperator({ ...managed, credentialsVersion: 0 });
    await expect(verify(token)).resolves.toMatchObject({
      sub: "operator-1", account_kind: "ADMIN_OPERATOR", credentials_version: 0,
    });
  });
});
