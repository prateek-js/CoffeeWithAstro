/**
 * Unit tests for the admin-UI credential verification + session helpers
 * (Task 44): bcrypt hash match/mismatch, failed-attempt lockout,
 * fail-closed config errors, and admin-UI session token issue/verify.
 *
 * BUG-006: the failure counter is now DB-backed (`admin_login_failures`),
 * so `@/lib/prisma` is mocked with a small in-memory stand-in that
 * preserves the counter semantics (upsert, increment, window reset,
 * lockout, delete).
 */
process.env.AUTH_SECRET = "test-auth-secret-for-admin-ui";

import { hash } from "bcryptjs";

jest.mock("@/lib/prisma", () => {
  type Row = {
    username: string;
    count: number;
    windowStart: Date;
    lockedUntil: Date | null;
  };
  const store = new Map<string, Row>();
  return {
    prisma: {
      adminLoginFailure: {
        findUnique: jest.fn(async ({ where }: { where: { username: string } }) =>
          store.get(where.username) ?? null,
        ),
        upsert: jest.fn(async ({ where }: { where: { username: string } }) => {
          const existing = store.get(where.username);
          if (existing) return existing;
          const row: Row = {
            username: where.username,
            count: 0,
            windowStart: new Date(0),
            lockedUntil: null,
          };
          store.set(where.username, row);
          return row;
        }),
        update: jest.fn(
          async ({
            where,
            data,
          }: {
            where: { username: string };
            data: { count: number; windowStart: Date; lockedUntil: Date | null };
          }) => {
            const row = store.get(where.username)!;
            row.count = data.count;
            row.windowStart = data.windowStart;
            row.lockedUntil = data.lockedUntil;
            return row;
          },
        ),
        delete: jest.fn(async ({ where }: { where: { username: string } }) => {
          const row = store.get(where.username) ?? null;
          store.delete(where.username);
          return row;
        }),
        deleteMany: jest.fn(async () => {
          store.clear();
          return { count: store.size };
        }),
      },
    },
  };
});

import {
  __resetAdminUiRateLimitForTests,
  createAdminUiSessionToken,
  getAdminUiCredentials,
  isAdminUiSessionValid,
  verifyAdminCredentials,
} from "./admin-auth";

const USERNAME = "ops-admin";
const PASSWORD = "correct-horse-battery-staple";

async function configureAdminUi(): Promise<void> {
  process.env.ADMIN_UI_USERNAME = USERNAME;
  process.env.ADMIN_UI_PASSWORD_HASH = await hash(PASSWORD, 4); // low cost for tests
}

beforeEach(async () => {
  await __resetAdminUiRateLimitForTests();
  delete process.env.ADMIN_UI_USERNAME;
  delete process.env.ADMIN_UI_PASSWORD_HASH;
  delete process.env.ADMIN_UI_SESSION_SECRET;
});

describe("getAdminUiCredentials", () => {
  it("fails closed when the username is missing", () => {
    process.env.ADMIN_UI_PASSWORD_HASH = "$2b$12$abcdefghijklmnopqrstuv";
    expect(getAdminUiCredentials()).toEqual({ error: "missing_username" });
  });

  it("fails closed when the hash is missing", () => {
    process.env.ADMIN_UI_USERNAME = USERNAME;
    expect(getAdminUiCredentials()).toEqual({ error: "missing_hash" });
  });

  it("fails closed when the hash is not bcrypt-shaped (e.g. plaintext)", () => {
    process.env.ADMIN_UI_USERNAME = USERNAME;
    process.env.ADMIN_UI_PASSWORD_HASH = "plaintext-password";
    expect(getAdminUiCredentials()).toEqual({ error: "bad_hash" });
  });
});

describe("verifyAdminCredentials", () => {
  it("accepts the configured username + password", async () => {
    await configureAdminUi();
    expect(await verifyAdminCredentials(USERNAME, PASSWORD)).toEqual({ ok: true });
  });

  it("rejects a wrong password", async () => {
    await configureAdminUi();
    const result = await verifyAdminCredentials(USERNAME, "wrong-password");
    expect(result).toEqual({ ok: false, reason: "invalid_credentials" });
  });

  it("rejects a wrong username even with the right password", async () => {
    await configureAdminUi();
    const result = await verifyAdminCredentials("someone-else", PASSWORD);
    expect(result).toEqual({ ok: false, reason: "invalid_credentials" });
  });

  it("is not configured → not_configured (fail closed)", async () => {
    const result = await verifyAdminCredentials(USERNAME, PASSWORD);
    expect(result).toEqual({ ok: false, reason: "not_configured" });
  });

  it("locks out after MAX_FAILED_ATTEMPTS failures, even with the correct password", async () => {
    await configureAdminUi();
    for (let i = 0; i < 5; i += 1) {
      await verifyAdminCredentials(USERNAME, "wrong");
    }
    const result = await verifyAdminCredentials(USERNAME, PASSWORD);
    expect(result).toEqual({ ok: false, reason: "locked" });
  });

  it("resets the failure counter after a successful login", async () => {
    await configureAdminUi();
    for (let i = 0; i < 4; i += 1) {
      await verifyAdminCredentials(USERNAME, "wrong");
    }
    expect(await verifyAdminCredentials(USERNAME, PASSWORD)).toEqual({ ok: true });
    // Without the reset the accumulated count would lock after just one
    // more failure; with it, four more failures still report invalid.
    for (let i = 0; i < 4; i += 1) {
      const result = await verifyAdminCredentials(USERNAME, "wrong");
      expect(result).toEqual({ ok: false, reason: "invalid_credentials" });
    }
  });

  it("counts failures per username independently", async () => {
    await configureAdminUi();
    for (let i = 0; i < 5; i += 1) {
      await verifyAdminCredentials("other-user", "wrong");
    }
    expect(await verifyAdminCredentials(USERNAME, PASSWORD)).toEqual({ ok: true });
  });
});

describe("admin-UI session tokens", () => {
  it("round-trips: createAdminUiSessionToken → isAdminUiSessionValid", async () => {
    const token = await createAdminUiSessionToken();
    expect(await isAdminUiSessionValid(token)).toBe(true);
  });

  it("rejects garbage, empty, and missing tokens", async () => {
    expect(await isAdminUiSessionValid(null)).toBe(false);
    expect(await isAdminUiSessionValid(undefined)).toBe(false);
    expect(await isAdminUiSessionValid("")).toBe(false);
    expect(await isAdminUiSessionValid("not-a-jwt")).toBe(false);
  });

  it("rejects a token signed with a different secret", async () => {
    const token = await createAdminUiSessionToken();
    process.env.AUTH_SECRET = "a-completely-different-secret";
    expect(await isAdminUiSessionValid(token)).toBe(false);
  });

  it("rejects a token that is not an admin-UI scope token", async () => {
    // Mint a same-secret HS256 token with `role` but NO `scope` claim —
    // the shape `lib/backend-token.ts` mints for FastAPI — and prove the
    // admin-UI validator rejects it (an Auth.js/backend token must never
    // double as an admin-UI password session).
    const { SignJWT } = await import("jose");
    const secret = new TextEncoder().encode(
      process.env.AUTH_SECRET as string,
    );
    const now = Math.floor(Date.now() / 1000);
    const roleOnlyToken = await new SignJWT({ role: "ADMIN" })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject("admin-1")
      .setIssuedAt(now)
      .setExpirationTime(now + 60)
      .sign(secret);
    expect(await isAdminUiSessionValid(roleOnlyToken)).toBe(false);
    // Sanity: the same validator accepts a properly scoped admin-UI token.
    const adminUiToken = await createAdminUiSessionToken();
    expect(await isAdminUiSessionValid(adminUiToken)).toBe(true);
  });
});
