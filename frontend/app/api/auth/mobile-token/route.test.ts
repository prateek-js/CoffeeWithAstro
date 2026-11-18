/**
 * Unit tests for the mobile Google-Sign-In token exchange route (Task 22).
 *
 * `@/lib/prisma` and `@/lib/backend-token` are mocked so these tests
 * exercise only the route handler's own logic (Google ID token
 * verification, find-or-create user/account/subscription, token minting) —
 * not real database or network calls. `global.fetch` is mocked to stand in
 * for Google's `tokeninfo` endpoint.
 */
import { NextRequest } from "next/server";

jest.mock("@/lib/prisma", () => ({
  prisma: {
    user: {
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    account: {
      upsert: jest.fn(),
    },
    subscription: {
      upsert: jest.fn(),
    },
    refreshToken: {
      create: jest.fn(),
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
const mockedCreate = prisma.user.create as jest.Mock;
const mockedUpdate = prisma.user.update as jest.Mock;
const mockedAccountUpsert = prisma.account.upsert as jest.Mock;
const mockedSubscriptionUpsert = prisma.subscription.upsert as jest.Mock;
const mockedRefreshCreate = (prisma.refreshToken.create as jest.Mock).mockResolvedValue({});
const mockedMintToken = mintBackendTokenForUser as jest.Mock;
const mockedMintRefreshToken = mintRefreshTokenForUser as jest.Mock;

const ORIGINAL_ENV = process.env;

function buildRequest(body: unknown) {
  return new NextRequest("http://localhost/api/auth/mobile-token", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

function mockGoogleTokenInfo(info: Record<string, unknown> | null, ok = true) {
  global.fetch = jest.fn().mockResolvedValue({
    ok,
    json: async () => info,
  }) as unknown as typeof fetch;
}

describe("POST /api/auth/mobile-token", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...ORIGINAL_ENV, AUTH_GOOGLE_ID: "expected-client-id" };
  });

  afterAll(() => {
    process.env = ORIGINAL_ENV;
  });

  it("returns 400 when idToken is missing", async () => {
    const response = await POST(buildRequest({}));
    expect(response.status).toBe(400);
    expect(mockedFindUnique).not.toHaveBeenCalled();
  });

  it("returns 401 when Google's tokeninfo call fails", async () => {
    mockGoogleTokenInfo(null, false);

    const response = await POST(buildRequest({ idToken: "bad-token" }));

    expect(response.status).toBe(401);
    expect(mockedFindUnique).not.toHaveBeenCalled();
  });

  it("returns 401 when the token's audience does not match any of this app's Google client ids", async () => {
    mockGoogleTokenInfo({
      aud: "some-other-client-id",
      sub: "google-sub-1",
      email: "user@example.com",
      email_verified: "true",
    });

    const response = await POST(buildRequest({ idToken: "token" }));

    expect(response.status).toBe(401);
  });

  it("accepts a token whose audience matches the mobile-only native client id", async () => {
    process.env = {
      ...ORIGINAL_ENV,
      AUTH_GOOGLE_ID: "expected-client-id",
      AUTH_GOOGLE_IOS_CLIENT_ID: "ios-client-id",
    };
    mockGoogleTokenInfo({
      aud: "ios-client-id",
      sub: "google-sub-3",
      email: "ios-user@example.com",
      email_verified: true,
    });
    mockedFindUnique.mockResolvedValue(null);
    mockedCreate.mockResolvedValue({
      id: "user-3",
      email: "ios-user@example.com",
      name: null,
      role: "USER",
    });
    mockedMintToken.mockResolvedValue("signed-jwt-3");

    const response = await POST(buildRequest({ idToken: "token" }));

    expect(response.status).toBe(200);
    expect(mockedMintToken).toHaveBeenCalledWith("user-3", "USER");
  });

  it("returns 401 when the email is not verified", async () => {
    mockGoogleTokenInfo({
      aud: "expected-client-id",
      sub: "google-sub-1",
      email: "user@example.com",
      email_verified: "false",
    });

    const response = await POST(buildRequest({ idToken: "token" }));

    expect(response.status).toBe(401);
  });

  it("creates a new FREE-tier user, links a Google account, and mints a token for a first-time signer", async () => {
    mockGoogleTokenInfo({
      aud: "expected-client-id",
      sub: "google-sub-1",
      email: "New.User@Example.com",
      email_verified: true,
      name: "New User",
      picture: "https://example.com/pic.png",
    });
    mockedFindUnique.mockResolvedValue(null);
    mockedCreate.mockResolvedValue({
      id: "user-1",
      email: "new.user@example.com",
      name: "New User",
      role: "USER",
    });
    mockedMintToken.mockResolvedValue("signed-jwt");

    const response = await POST(buildRequest({ idToken: "token" }));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(mockedCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          email: "new.user@example.com",
          role: "USER",
          // TASK-055: new accounts join with the GENERAL experience.
          profileType: "GENERAL",
        }),
      }),
    );
    expect(mockedAccountUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          provider_providerAccountId: {
            provider: "google",
            providerAccountId: "google-sub-1",
          },
        },
      }),
    );
    expect(mockedSubscriptionUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: "user-1" },
        create: { userId: "user-1", tier: "FREE" },
      }),
    );
    expect(mockedMintToken).toHaveBeenCalledWith("user-1", "USER");
    expect(body).toEqual({
      token: "signed-jwt",
      user: { id: "user-1", email: "new.user@example.com", name: "New User", role: "USER" },
    });
  });

  it("reuses an existing user by email without creating a duplicate", async () => {
    mockGoogleTokenInfo({
      aud: "expected-client-id",
      sub: "google-sub-2",
      email: "existing@example.com",
      email_verified: true,
    });
    mockedFindUnique.mockResolvedValue({
      id: "user-2",
      email: "existing@example.com",
      name: "Existing",
      role: "USER",
    });
    mockedMintToken.mockResolvedValue("signed-jwt-2");

    const response = await POST(buildRequest({ idToken: "token" }));

    expect(response.status).toBe(200);
    expect(mockedCreate).not.toHaveBeenCalled();
    expect(mockedUpdate).not.toHaveBeenCalled();
    expect(mockedMintToken).toHaveBeenCalledWith("user-2", "USER");
  });
  it("returns no refreshToken by default (Task 22 contract unchanged)", async () => {
    mockGoogleTokenInfo({
      aud: "expected-client-id",
      sub: "google-sub-4",
      email: "refresh-off@example.com",
      email_verified: true,
    });
    mockedFindUnique.mockResolvedValue(null);
    mockedCreate.mockResolvedValue({
      id: "user-4",
      email: "refresh-off@example.com",
      name: null,
      role: "USER",
    });
    mockedMintToken.mockResolvedValue("signed-jwt-4");

    const response = await POST(buildRequest({ idToken: "token" }));

    expect(response.status).toBe(200);
    const body = (await response.json()) as Record<string, unknown>;
    expect(body.refreshToken).toBeUndefined();
  });

  it("mints a refresh token when includeRefreshToken is true (Task 45 biometric enable)", async () => {
    mockGoogleTokenInfo({
      aud: "expected-client-id",
      sub: "google-sub-5",
      email: "refresh-on@example.com",
      email_verified: true,
    });
    mockedFindUnique.mockResolvedValue(null);
    mockedCreate.mockResolvedValue({
      id: "user-5",
      email: "refresh-on@example.com",
      name: null,
      role: "USER",
    });
    mockedMintToken.mockResolvedValue("signed-jwt-5");
    // BUG-005: mintRefreshTokenForUser now returns the full bundle and the
    // route registers the jti so the refresh route can rotate against it.
    mockedMintRefreshToken.mockResolvedValue({
      token: "long-lived-refresh-token",
      jti: "jti-5",
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    });

    const response = await POST(buildRequest({ idToken: "token", includeRefreshToken: true }));

    expect(response.status).toBe(200);
    expect(mockedMintRefreshToken).toHaveBeenCalledWith("user-5");
    expect(mockedRefreshCreate).toHaveBeenCalledWith({
      data: { jti: "jti-5", userId: "user-5", expiresAt: expect.any(Date) },
    });
    const body = (await response.json()) as Record<string, unknown>;
    expect(body.refreshToken).toBe("long-lived-refresh-token");
  });

  it("does NOT touch the refresh_tokens table when includeRefreshToken is false", async () => {
    mockGoogleTokenInfo({
      aud: "expected-client-id",
      sub: "google-sub-6",
      email: "refresh-off-2@example.com",
      email_verified: true,
    });
    mockedFindUnique.mockResolvedValue(null);
    mockedCreate.mockResolvedValue({
      id: "user-6",
      email: "refresh-off-2@example.com",
      name: null,
      role: "USER",
    });
    mockedMintToken.mockResolvedValue("signed-jwt-6");

    const response = await POST(buildRequest({ idToken: "token" }));

    expect(response.status).toBe(200);
    expect(mockedRefreshCreate).not.toHaveBeenCalled();
  });
});
