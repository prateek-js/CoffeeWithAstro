/**
 * Unit tests for the mobile refresh-token exchange route (Task 45 —
 * biometric login).
 *
 * `@/lib/prisma` and `@/lib/backend-token` are mocked (mirroring
 * `route.test.ts` for the sibling mobile-token route), but the refresh
 * tokens themselves are REAL `jose`-signed JWTs so the route's signature,
 * expiry, `typ` marker, and tamper-rejection behavior are exercised
 * cryptographically, not just as mock shapes.
 */
import { SignJWT } from "jose";
import { NextRequest } from "next/server";

jest.mock("@/lib/prisma", () => ({
  prisma: {
    user: {
      findUnique: jest.fn(),
    },
    refreshToken: {
      updateMany: jest.fn(),
      create: jest.fn(),
      deleteMany: jest.fn(),
    },
  },
}));

jest.mock("@/lib/backend-token", () => ({
  mintBackendTokenForUser: jest.fn(),
  mintRefreshTokenForUser: jest.fn(),
}));

import { mintBackendTokenForUser, mintRefreshTokenForUser } from "@/lib/backend-token";
import { prisma } from "@/lib/prisma";

import { POST } from "./route";

const mockedFindUnique = prisma.user.findUnique as jest.Mock;
const mockedRevoke = prisma.refreshToken.updateMany as jest.Mock;
const mockedRegisterNew = prisma.refreshToken.create as jest.Mock;
const mockedPrune = prisma.refreshToken.deleteMany as jest.Mock;
const mockedMintAccess = mintBackendTokenForUser as jest.Mock;
const mockedMintRefresh = mintRefreshTokenForUser as jest.Mock;

const TEST_SECRET = "test-auth-secret-for-mobile-refresh-tests";
const WRONG_SECRET = "a-completely-different-secret-not-used-for-signing";

const ORIGINAL_ENV = process.env;

function buildRequest(body: unknown) {
  return new NextRequest("http://localhost/api/auth/mobile-refresh", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

async function signRefreshToken(
  userId: string,
  {
    secret = TEST_SECRET,
    typ = "mobile-refresh",
    expiresInSeconds = 30 * 24 * 60 * 60,
    role,
    jti = "test-jti",
  }: { secret?: string; typ?: string | null; expiresInSeconds?: number; role?: string; jti?: string } = {},
): Promise<string> {
  const nowSeconds = Math.floor(Date.now() / 1000);
  const claims: Record<string, unknown> = {};
  if (typ) {
    claims.typ = typ;
  }
  if (role) {
    claims.role = role;
  }
  return await new SignJWT(claims)
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt(nowSeconds)
    .setExpirationTime(nowSeconds + expiresInSeconds)
    .setJti(jti)
    .sign(new TextEncoder().encode(secret));
}

function tamperSignature(token: string): string {
  // Flip the FIRST signature character, not the last: the final base64url
  // char of a 32-byte HS256 signature carries only 2 significant bits, so
  // `A`↔`B` there can decode to the identical signature and the "tampered"
  // token still verifies (intermittent flake). The first char carries 6
  // significant bits, so any flip guarantees a different signature.
  const parts = token.split(".");
  const signature = parts[2];
  const flipped = signature.charAt(0) === "A" ? "B" : "A";
  return [parts[0], parts[1], flipped + signature.slice(1)].join(".");
}

describe("POST /api/auth/mobile-refresh", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.AUTH_SECRET = TEST_SECRET;
    mockedMintAccess.mockResolvedValue("fresh-access-token");
    mockedMintRefresh.mockResolvedValue({
      token: "rotated-refresh-token",
      jti: "new-jti",
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    });
    // Default: the conditional revoke wins (token not previously rotated).
    mockedRevoke.mockResolvedValue({ count: 1 });
    mockedRegisterNew.mockResolvedValue({});
    mockedPrune.mockResolvedValue({ count: 0 });
  });

  afterAll(() => {
    process.env = ORIGINAL_ENV;
  });

  it("returns 400 when refreshToken is missing", async () => {
    const response = await POST(buildRequest({}));
    expect(response.status).toBe(400);
    expect(mockedFindUnique).not.toHaveBeenCalled();
  });

  it("returns 400 for malformed JSON", async () => {
    const request = new NextRequest("http://localhost/api/auth/mobile-refresh", {
      method: "POST",
      body: "not-json",
    });
    const response = await POST(request);
    expect(response.status).toBe(400);
  });

  it("returns 401 for a token signed with the wrong secret", async () => {
    const token = await signRefreshToken("user-1", { secret: WRONG_SECRET });

    const response = await POST(buildRequest({ refreshToken: token }));

    expect(response.status).toBe(401);
    expect(mockedFindUnique).not.toHaveBeenCalled();
  });

  it("returns 401 for an expired refresh token", async () => {
    const token = await signRefreshToken("user-1", { expiresInSeconds: -10 });

    const response = await POST(buildRequest({ refreshToken: token }));

    expect(response.status).toBe(401);
  });

  it("returns 401 for a tampered refresh token", async () => {
    const token = tamperSignature(await signRefreshToken("user-1"));

    const response = await POST(buildRequest({ refreshToken: token }));

    expect(response.status).toBe(401);
  });

  it("returns 401 for an ACCESS token (no typ marker) replayed as a refresh token", async () => {
    // backend-token's access token carries `role` but no `typ` — the route
    // must reject it even though the signature verifies.
    const nowSeconds = Math.floor(Date.now() / 1000);
    const token = await new SignJWT({ role: "USER" })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject("user-1")
      .setIssuedAt(nowSeconds)
      .setExpirationTime(nowSeconds + 5 * 60)
      .sign(new TextEncoder().encode(TEST_SECRET));

    const response = await POST(buildRequest({ refreshToken: token }));

    expect(response.status).toBe(401);
    expect(mockedFindUnique).not.toHaveBeenCalled();
  });

  it("returns 401 when the user no longer exists (deleted account fails closed)", async () => {
    const token = await signRefreshToken("user-1");
    mockedFindUnique.mockResolvedValue(null);

    const response = await POST(buildRequest({ refreshToken: token }));

    expect(response.status).toBe(401);
    expect(mockedMintAccess).not.toHaveBeenCalled();
    expect(mockedRevoke).not.toHaveBeenCalled();
  });

  it("returns 401 for a REPLAYED token whose row is already revoked (BUG-005), with no side effects", async () => {
    const token = await signRefreshToken("user-1", { jti: "old-jti" });
    mockedFindUnique.mockResolvedValue({
      id: "user-1",
      email: "user@example.com",
      name: "User",
      role: "USER",
    });
    mockedRevoke.mockResolvedValue({ count: 0 }); // already rotated/replayed

    const response = await POST(buildRequest({ refreshToken: token }));

    expect(response.status).toBe(401);
    expect(mockedRevoke).toHaveBeenCalledWith({
      where: { jti: "old-jti", revokedAt: null },
      data: expect.objectContaining({ revokedAt: expect.any(Date) }),
    });
    // No replacement minted/registered, no access token minted.
    expect(mockedMintRefresh).not.toHaveBeenCalled();
    expect(mockedRegisterNew).not.toHaveBeenCalled();
    expect(mockedMintAccess).not.toHaveBeenCalled();
  });

  it("rejects a token whose jti was never registered (pre-BUG-005 token or foreign token)", async () => {
    const token = await signRefreshToken("user-1", { jti: "never-registered" });
    mockedFindUnique.mockResolvedValue({
      id: "user-1",
      email: "user@example.com",
      name: "User",
      role: "USER",
    });
    mockedRevoke.mockResolvedValue({ count: 0 });

    const response = await POST(buildRequest({ refreshToken: token }));

    expect(response.status).toBe(401);
    expect(mockedMintAccess).not.toHaveBeenCalled();
  });

  it("mints a fresh access token and a rotated refresh token for a valid refresh token, re-reading the CURRENT role", async () => {
    const token = await signRefreshToken("user-1", { jti: "old-jti" });
    mockedFindUnique.mockResolvedValue({
      id: "user-1",
      email: "user@example.com",
      name: "User",
      role: "ADMIN", // promoted since the original sign-in
    });

    const response = await POST(buildRequest({ refreshToken: token }));

    expect(response.status).toBe(200);
    expect(mockedFindUnique).toHaveBeenCalledWith({ where: { id: "user-1" } });
    expect(mockedMintAccess).toHaveBeenCalledWith("user-1", "ADMIN");
    expect(mockedMintRefresh).toHaveBeenCalledWith("user-1");
    // BUG-005: the presented jti is revoked, and the replacement is
    // registered with its own jti before any of it is returned.
    expect(mockedRevoke).toHaveBeenCalledWith({
      where: { jti: "old-jti", revokedAt: null },
      data: expect.objectContaining({ revokedAt: expect.any(Date) }),
    });
    expect(mockedRegisterNew).toHaveBeenCalledWith({
      data: { jti: "new-jti", userId: "user-1", expiresAt: expect.any(Date) },
    });

    const body = (await response.json()) as {
      token: string;
      refreshToken: string;
      user: { id: string; role: string };
    };
    expect(body.token).toBe("fresh-access-token");
    expect(body.refreshToken).toBe("rotated-refresh-token");
    expect(body.user.role).toBe("ADMIN");
  });
});
