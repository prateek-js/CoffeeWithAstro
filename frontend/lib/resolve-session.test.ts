/**
 * Unit tests for `resolveSession` (Task 22 review iteration 1, Important
 * finding: this bearer-JWT fallback path had zero test coverage despite
 * gating the already-shipped, tier-enforced `/api/kundli` endpoints).
 *
 * `@/auth` is mocked so the "cookie session" side of `resolveSession` is
 * fully controlled; the bearer-token side is exercised against real `jose`
 * signing/verification (mirroring `frontend/lib/backend-token.test.ts`'s
 * approach) so these tests prove the actual cryptographic behavior, not
 * just that some mock was called.
 */
import { SignJWT } from "jose";
import type { Session } from "next-auth";
import { NextRequest } from "next/server";

jest.mock("@/auth", () => ({
  auth: jest.fn(),
}));

import { auth } from "@/auth";

import { resolveSession } from "./resolve-session";

const mockedAuth = auth as unknown as jest.Mock;

const TEST_SECRET = "test-auth-secret-for-resolve-session-tests";
const WRONG_SECRET = "a-completely-different-secret-not-used-for-signing";

function fakeCookieSession(userId: string): Session {
  return {
    user: { id: userId, role: "USER" },
    expires: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  } as unknown as Session;
}

async function signToken(
  userId: string,
  role: string,
  {
    secret = TEST_SECRET,
    expiresInSeconds = 5 * 60,
  }: { secret?: string; expiresInSeconds?: number } = {},
): Promise<string> {
  const nowSeconds = Math.floor(Date.now() / 1000);
  return await new SignJWT({ role })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt(nowSeconds)
    .setExpirationTime(nowSeconds + expiresInSeconds)
    .sign(new TextEncoder().encode(secret));
}

/** Flips one character in a signed JWT's signature segment, producing a
 * token that is well-formed (three dot-separated parts, valid header/claims)
 * but whose signature no longer verifies — a tampered token, as opposed to
 * one signed with the wrong secret outright.
 *
 * Note (Task 45 fix iteration 1, pre-existing flake): the LAST character of
 * a base64url segment encodes only 6 - (bits % 8)... for a 32-byte HS256
 * signature the final char carries just 2 significant bits, so flipping
 * `A`↔`B` can decode to the IDENTICAL signature and the "tampered" token
 * still verifies (~25% of runs). Flip the first character instead — it
 * carries 6 significant bits, so any change there guarantees a different
 * decoded signature. */
function tamperSignature(token: string): string {
  const parts = token.split(".");
  const signature = parts[2];
  const firstChar = signature.charAt(0);
  const replacement = firstChar === "A" ? "B" : "A";
  parts[2] = replacement + signature.slice(1);
  return parts.join(".");
}

function requestWithAuthHeader(header?: string): NextRequest {
  return new NextRequest("http://localhost/api/kundli", {
    headers: header ? { Authorization: header } : undefined,
  });
}

describe("resolveSession", () => {
  const originalSecret = process.env.AUTH_SECRET;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.AUTH_SECRET = TEST_SECRET;
  });

  afterAll(() => {
    process.env.AUTH_SECRET = originalSecret;
  });

  it("authenticates via a valid, correctly-signed, non-expired bearer JWT when there is no cookie session", async () => {
    mockedAuth.mockResolvedValue(null);
    const token = await signToken("user-mobile-1", "USER");

    const session = await resolveSession(requestWithAuthHeader(`Bearer ${token}`));

    expect(session).not.toBeNull();
    expect(session?.user?.id).toBe("user-mobile-1");
    expect(session?.user?.role).toBe("USER");
  });

  it("rejects an expired bearer JWT without throwing", async () => {
    mockedAuth.mockResolvedValue(null);
    const token = await signToken("user-mobile-2", "USER", { expiresInSeconds: -60 });

    const session = await resolveSession(requestWithAuthHeader(`Bearer ${token}`));

    expect(session).toBeNull();
  });

  it("rejects a bearer JWT with a tampered signature", async () => {
    mockedAuth.mockResolvedValue(null);
    const token = await signToken("user-mobile-3", "USER");

    const session = await resolveSession(
      requestWithAuthHeader(`Bearer ${tamperSignature(token)}`),
    );

    expect(session).toBeNull();
  });

  it("rejects a bearer JWT signed with a different secret", async () => {
    mockedAuth.mockResolvedValue(null);
    const token = await signToken("user-mobile-4", "USER", { secret: WRONG_SECRET });

    const session = await resolveSession(requestWithAuthHeader(`Bearer ${token}`));

    expect(session).toBeNull();
  });

  it("prefers the cookie session over a bearer token when both are present", async () => {
    mockedAuth.mockResolvedValue(fakeCookieSession("cookie-user"));
    const bearerToken = await signToken("bearer-user", "USER");

    const session = await resolveSession(requestWithAuthHeader(`Bearer ${bearerToken}`));

    expect(session?.user?.id).toBe("cookie-user");
  });

  it("falls through cleanly to unauthenticated when there is no cookie session and no Authorization header", async () => {
    mockedAuth.mockResolvedValue(null);

    const session = await resolveSession(requestWithAuthHeader());

    expect(session).toBeNull();
  });

  it("falls through cleanly for a malformed Authorization header (wrong scheme)", async () => {
    mockedAuth.mockResolvedValue(null);

    const session = await resolveSession(requestWithAuthHeader("Basic dXNlcjpwYXNz"));

    expect(session).toBeNull();
  });

  it("falls through cleanly for a 'Bearer' header with no token", async () => {
    mockedAuth.mockResolvedValue(null);

    const session = await resolveSession(requestWithAuthHeader("Bearer "));

    expect(session).toBeNull();
  });

  it("returns null when there is no cookie session and no request is provided", async () => {
    mockedAuth.mockResolvedValue(null);

    const session = await resolveSession();

    expect(session).toBeNull();
    expect(mockedAuth).toHaveBeenCalledTimes(1);
  });

  it("returns null for a well-formed bearer token when AUTH_SECRET is not configured", async () => {
    mockedAuth.mockResolvedValue(null);
    const token = await signToken("user-mobile-5", "USER");
    delete process.env.AUTH_SECRET;

    const session = await resolveSession(requestWithAuthHeader(`Bearer ${token}`));

    expect(session).toBeNull();
  });

  it("returns null for a bearer token missing a role claim", async () => {
    mockedAuth.mockResolvedValue(null);
    const nowSeconds = Math.floor(Date.now() / 1000);
    const token = await new SignJWT({})
      .setProtectedHeader({ alg: "HS256" })
      .setSubject("user-mobile-6")
      .setIssuedAt(nowSeconds)
      .setExpirationTime(nowSeconds + 300)
      .sign(new TextEncoder().encode(TEST_SECRET));

    const session = await resolveSession(requestWithAuthHeader(`Bearer ${token}`));

    expect(session).toBeNull();
  });
});

