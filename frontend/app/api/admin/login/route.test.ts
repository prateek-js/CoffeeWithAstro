/**
 * Unit tests for `POST /api/admin/login` (Task 44): the layered gate
 * (no session → 401, non-ADMIN session → 403, ADMIN session + bad
 * credentials → 401, ADMIN session + correct credentials → 200 + cookie),
 * lockout (429), and the ADMIN-session-without-password rejection that
 * proves the password layer cannot be bypassed by the role gate.
 *
 * BUG-006: the failure counter is DB-backed, so `@/lib/prisma` is mocked
 * with an in-memory stand-in (same approach as `lib/admin-auth.test.ts`).
 */
jest.mock("@/lib/resolve-session", () => ({
  resolveSession: jest.fn(),
}));

jest.mock("@/lib/prisma", () => {
  const store = new Map<
    string,
    { username: string; count: number; windowStart: Date; lockedUntil: Date | null }
  >();
  return {
    prisma: {
      adminLoginFailure: {
        findUnique: jest.fn(async ({ where }: { where: { username: string } }) =>
          store.get(where.username) ?? null,
        ),
        upsert: jest.fn(async ({ where }: { where: { username: string } }) => {
          const existing = store.get(where.username);
          if (existing) return existing;
          const row = {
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
          return { count: 0 };
        }),
      },
    },
  };
});

process.env.AUTH_SECRET = "test-auth-secret-for-admin-login";

import { hash } from "bcryptjs";

import { resolveSession } from "@/lib/resolve-session";
import { __resetAdminUiRateLimitForTests } from "@/lib/admin-auth";

import { POST } from "./route";

const mockedResolveSession = resolveSession as unknown as jest.Mock;

function fakeSession(role: "USER" | "ADMIN") {
  return {
    user: { id: "admin-1", role },
    expires: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  } as never;
}

function makeRequest(body: unknown): Request {
  return new Request("http://localhost/api/admin/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function configureAdminUi(): Promise<void> {
  process.env.ADMIN_UI_USERNAME = "ops-admin";
  process.env.ADMIN_UI_PASSWORD_HASH = await hash("correct-horse", 4);
}

beforeEach(async () => {
  jest.clearAllMocks();
  await __resetAdminUiRateLimitForTests();
  delete process.env.ADMIN_UI_USERNAME;
  delete process.env.ADMIN_UI_PASSWORD_HASH;
});

describe("POST /api/admin/login", () => {
  it("returns 401 without any session (even with correct credentials)", async () => {
    await configureAdminUi();
    mockedResolveSession.mockResolvedValue(null);

    const response = await POST(makeRequest({ username: "ops-admin", password: "correct-horse" }));

    expect(response.status).toBe(401);
  });

  it("returns 403 for a non-ADMIN session with correct credentials", async () => {
    await configureAdminUi();
    mockedResolveSession.mockResolvedValue(fakeSession("USER"));

    const response = await POST(makeRequest({ username: "ops-admin", password: "correct-horse" }));

    expect(response.status).toBe(403);
  });

  it("returns 401 for an ADMIN session with wrong credentials", async () => {
    await configureAdminUi();
    mockedResolveSession.mockResolvedValue(fakeSession("ADMIN"));

    const response = await POST(makeRequest({ username: "ops-admin", password: "wrong" }));

    expect(response.status).toBe(401);
    const data = await response.json();
    expect(data.error).toBe("invalid_credentials");
  });

  it("returns 200 and sets the admin-UI cookie for an ADMIN with correct credentials", async () => {
    await configureAdminUi();
    mockedResolveSession.mockResolvedValue(fakeSession("ADMIN"));

    const response = await POST(makeRequest({ username: "ops-admin", password: "correct-horse" }));

    expect(response.status).toBe(200);
    const setCookie = response.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain("admin-ui-session=");
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("Max-Age=1800");
  });

  it("returns 429 after repeated failures (lockout)", async () => {
    await configureAdminUi();
    mockedResolveSession.mockResolvedValue(fakeSession("ADMIN"));

    for (let i = 0; i < 5; i += 1) {
      await POST(makeRequest({ username: "ops-admin", password: "wrong" }));
    }
    const response = await POST(makeRequest({ username: "ops-admin", password: "correct-horse" }));

    expect(response.status).toBe(429);
    const data = await response.json();
    expect(data.error).toBe("locked");
  });

  it("returns 400 when username/password are missing", async () => {
    mockedResolveSession.mockResolvedValue(fakeSession("ADMIN"));
    const response = await POST(makeRequest({}));
    expect(response.status).toBe(400);
  });

  it("returns 401 not_configured when the legacy credential hash is unset", async () => {
    mockedResolveSession.mockResolvedValue(fakeSession("ADMIN"));
    process.env.ADMIN_UI_USERNAME = "ops-admin";
    const response = await POST(makeRequest({ username: "ops-admin", password: "whatever" }));
    expect(response.status).toBe(401);
    const data = await response.json();
    expect(data.error).toBe("not_configured");
  });
});
