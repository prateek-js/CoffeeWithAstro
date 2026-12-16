/**
 * Unit tests for the kundli collection route handlers.
 *
 * `@/auth`, `@/lib/prisma`, and `@/lib/api` are mocked so these tests
 * exercise only the route handler's own logic (auth gate, validation,
 * scoping the query to the session's user id, geocode failure handling) —
 * not real database or network calls.
 *
 * `@/lib/resolve-session` itself is intentionally left unmocked — only the
 * `auth()` it wraps is mocked above — so the "Bearer token auth" tests near
 * the bottom of this file exercise the real bearer-JWT verification path
 * (signature check, expiry, claim shape) end-to-end through the route, not
 * just a mocked stand-in for it. Real cookie-session coverage for the rest
 * of this file is unaffected, since `resolveSession` tries `auth()` first
 * and returns immediately when it resolves a session.
 */
import { SignJWT } from "jose";
import { NextRequest } from "next/server";

jest.mock("@/auth", () => ({
  auth: jest.fn(),
}));

jest.mock("@/lib/prisma", () => ({
  prisma: {
    kundli: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      count: jest.fn(),
    },
    subscription: {
      findUnique: jest.fn(),
    },
    appSettings: {
      upsert: jest.fn(),
    },
    $transaction: jest.fn(),
  },
}));

jest.mock("@/lib/api", () => ({
  geocodePlace: jest.fn(),
}));

import { Prisma } from "@/app/generated/prisma/client";
import { auth } from "@/auth";
import { geocodePlace } from "@/lib/api";
import { prisma } from "@/lib/prisma";

import { GET, POST } from "./route";

// `auth` is an overloaded function (no-arg session lookup vs. middleware
// wrapper usage); casting through `jest.MockedFunction<typeof auth>` picks
// up the wrong overload's parameter/return types, so mock it loosely here
// and rely on the test bodies for type safety.
const mockedAuth = auth as unknown as jest.Mock;
const mockedFindMany = prisma.kundli.findMany as jest.Mock;
const mockedFindUnique = prisma.kundli.findUnique as jest.Mock;
const mockedCreate = prisma.kundli.create as jest.Mock;
const mockedCount = prisma.kundli.count as jest.Mock;
const mockedSubscriptionFindUnique = prisma.subscription.findUnique as jest.Mock;
const mockedAppSettingsUpsert = prisma.appSettings.upsert as jest.Mock;
const mockedTransaction = prisma.$transaction as jest.Mock;
const mockedGeocode = geocodePlace as jest.Mock;

function fakeSession(userId: string) {
  return {
    user: { id: userId, role: "USER" },
    expires: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  } as never;
}

function buildPostRequest(body: unknown, headers?: Record<string, string>) {
  return new NextRequest("http://localhost/api/kundli", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json", ...headers },
  });
}

// -- Bearer-token auth (mobile, `resolveSession` fallback) test helpers ----
//
// These sign a real HS256 JWT the same shape `mintBackendTokenForUser`/
// `getBackendToken` produce (`frontend/lib/backend-token.ts`), so the tests
// below exercise `resolveSession`'s actual `jwtVerify` call, not a mock.

const BEARER_TEST_SECRET = "test-auth-secret-for-kundli-route-bearer-tests";

async function signBearerToken(
  userId: string,
  role: string,
  expiresInSeconds = 5 * 60,
): Promise<string> {
  const nowSeconds = Math.floor(Date.now() / 1000);
  return await new SignJWT({ role })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt(nowSeconds)
    .setExpirationTime(nowSeconds + expiresInSeconds)
    .sign(new TextEncoder().encode(BEARER_TEST_SECRET));
}

function bearerHeader(token: string): Record<string, string> {
  return { Authorization: `Bearer ${token}` };
}

/**
 * A small stateful fake used only by the concurrency regression test below.
 * Unlike the stateless `mockedCount`/`mockedCreate` used elsewhere in this
 * file (which just return whatever a single test hard-codes), this fake
 * tracks a real, shared list of kundlis and deliberately yields to the
 * microtask queue inside `count`/`create` — reopening the exact TOCTOU
 * window the pre-fix `count()` then `create()` sequence left open — so two
 * concurrent route invocations actually interleave instead of running one
 * fully to completion before the other starts.
 *
 * `transaction` serializes access to the callback the route passes to
 * `prisma.$transaction`, modelling the real guarantee a Postgres
 * `Serializable` transaction gives the fixed route: two concurrent
 * count-check-create bodies cannot both observe the same pre-insert count.
 * If the route under test stopped routing its count/create calls through
 * `prisma.$transaction` (i.e. regressed to the pre-fix behavior), this lock
 * would simply never be engaged and the race below would reproduce.
 */
/**
 * A real `PrismaClientKnownRequestError` shaped like the serialization
 * failure Postgres raises when a `Serializable` transaction is aborted
 * (code `P2034`). `isSerializationFailure` in the route under test does an
 * `instanceof` check, so a plain object literal would not satisfy it — this
 * must be a genuine instance of the class the route imports.
 */
function serializationFailureError() {
  return new Prisma.PrismaClientKnownRequestError("Transaction failed", {
    code: "P2034",
    clientVersion: "test",
  });
}

function createConcurrencyTestStore(initialCount: number) {
  const kundlis: Array<{ id: string; userId: string }> = Array.from(
    { length: initialCount },
    (_, i) => ({ id: `seed-${i}`, userId: "user-1" }),
  );
  let nextId = 0;
  let locked = false;
  const waiters: Array<() => void> = [];

  const count = jest.fn(async ({ where }: { where: { userId: string } }) => {
    await Promise.resolve();
    return kundlis.filter((k) => k.userId === where.userId).length;
  });

  const create = jest.fn(
    async ({ data }: { data: { userId: string } & Record<string, unknown> }) => {
      await Promise.resolve();
      nextId += 1;
      const kundli = { id: `new-${nextId}`, ...data };
      kundlis.push(kundli);
      return kundli;
    },
  );

  const transaction = jest.fn(
    async (
      fn: (tx: {
        kundli: { count: typeof count; create: typeof create };
      }) => Promise<unknown>,
    ) => {
      if (locked) {
        await new Promise<void>((resolve) => waiters.push(resolve));
      }
      locked = true;
      try {
        return await fn({ kundli: { count, create } });
      } finally {
        locked = false;
        waiters.shift()?.();
      }
    },
  );

  return { kundlis, count, create, transaction };
}

describe("GET /api/kundli", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("returns 401 when there is no authenticated session", async () => {
    mockedAuth.mockResolvedValue(null);

    const response = await GET(new NextRequest("http://localhost/api/kundli"));

    expect(response.status).toBe(401);
    expect(mockedFindMany).not.toHaveBeenCalled();
  });

  it("scopes the query to the authenticated user's id only", async () => {
    mockedAuth.mockResolvedValue(fakeSession("user-1"));
    mockedFindMany.mockResolvedValue([{ id: "k1", userId: "user-1" }]);

    const response = await GET(new NextRequest("http://localhost/api/kundli"));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(mockedFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: "user-1" } }),
    );
    expect(body).toEqual([{ id: "k1", userId: "user-1", isPublic: false }]);
  });

  it("exposes only an isPublic boolean for an owner's published chart", async () => {
    mockedAuth.mockResolvedValue(fakeSession("user-1"));
    mockedFindMany.mockResolvedValue([{ id: "k1", userId: "user-1", publicChart: { id: "public-1" } }]);
    const response = await GET(new NextRequest("http://localhost/api/kundli"));
    expect(await response.json()).toEqual([{ id: "k1", userId: "user-1", isPublic: true }]);
    expect(mockedFindMany).toHaveBeenCalledWith(expect.objectContaining({
      include: { publicChart: { select: { id: true } } },
    }));
  });
});

describe("POST /api/kundli", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // Default: no Subscription row (treated as FREE) and well under the
    // free-tier limit — individual tests override these to exercise the
    // limit-enforcement branch.
    mockedSubscriptionFindUnique.mockResolvedValue(null);
    mockedCount.mockResolvedValue(0);
    // Task E: the limit is now read from AppSettings (defaulting to 5 via
    // the seeded singleton row) instead of the old hardcoded constant.
    mockedAppSettingsUpsert.mockResolvedValue({ maxFreeKundlis: 5 });
    // Default `$transaction` just runs the callback against the same mocked
    // `prisma` object, so `tx.kundli.count`/`tx.kundli.create` inside the
    // route resolve to `mockedCount`/`mockedCreate` — existing tests below
    // assert against those mocks directly and don't need to know the route
    // wraps them in a transaction. The dedicated concurrency test further
    // down replaces this with a stateful fake that actually models the
    // race.
    mockedTransaction.mockImplementation(
      async (fn: (tx: typeof prisma) => Promise<unknown>) => fn(prisma),
    );
  });

  it("returns 401 when there is no authenticated session", async () => {
    mockedAuth.mockResolvedValue(null);

    const response = await POST(buildPostRequest({}));

    expect(response.status).toBe(401);
    expect(mockedCreate).not.toHaveBeenCalled();
  });

  it("returns 422 and does not create a record for an invalid payload", async () => {
    mockedAuth.mockResolvedValue(fakeSession("user-1"));

    const response = await POST(
      buildPostRequest({
        name: "",
        dateOfBirth: "",
        timeOfBirth: "not-a-time",
        placeOfBirth: "x",
      }),
    );
    const body = await response.json();

    expect(response.status).toBe(422);
    expect(body.error).toBe("validation_error");
    expect(Object.keys(body.fields)).toEqual(
      expect.arrayContaining([
        "name",
        "dateOfBirth",
        "timeOfBirth",
        "placeOfBirth",
      ]),
    );
    expect(mockedCreate).not.toHaveBeenCalled();
  });

  it("creates a kundli owned by the authenticated user and stores geocoded coordinates", async () => {
    mockedAuth.mockResolvedValue(fakeSession("user-1"));
    mockedGeocode.mockResolvedValue({
      lat: 12.9,
      lng: 77.6,
      displayName: "Bengaluru, India",
    });
    mockedCreate.mockResolvedValue({
      id: "k1",
      userId: "user-1",
      name: "Alice",
      latitude: 12.9,
      longitude: 77.6,
    });

    const response = await POST(
      buildPostRequest({
        name: "Alice",
        dateOfBirth: "1990-01-01",
        timeOfBirth: "10:30",
        placeOfBirth: "Bengaluru",
      }),
    );
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(mockedGeocode).toHaveBeenCalledWith("Bengaluru");
    expect(mockedCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: "user-1",
          latitude: 12.9,
          longitude: 77.6,
        }),
      }),
    );
    expect(body.userId).toBe("user-1");
  });

  it("still creates the kundli with null coordinates when geocoding fails", async () => {
    mockedAuth.mockResolvedValue(fakeSession("user-1"));
    mockedGeocode.mockResolvedValue(null);
    mockedCreate.mockResolvedValue({ id: "k2", userId: "user-1" });

    const response = await POST(
      buildPostRequest({
        name: "Bob",
        dateOfBirth: "1990-01-01",
        timeOfBirth: "10:30",
        placeOfBirth: "Nowhereville",
      }),
    );

    expect(response.status).toBe(201);
    expect(mockedCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ latitude: null, longitude: null }),
      }),
    );
  });

  // -- Free-tier kundli limit (plan.md Task 20 acceptance criterion) -----

  it("returns 403 kundli_limit_reached when a free user already has 5 kundlis", async () => {
    mockedAuth.mockResolvedValue(fakeSession("user-1"));
    mockedSubscriptionFindUnique.mockResolvedValue({ tier: "FREE" });
    mockedCount.mockResolvedValue(5);

    const response = await POST(
      buildPostRequest({
        name: "Sixth Kundli",
        dateOfBirth: "1990-01-01",
        timeOfBirth: "10:30",
        placeOfBirth: "Bengaluru",
      }),
    );
    const body = await response.json();

    expect(response.status).toBe(403);
    expect(body).toEqual({ error: "kundli_limit_reached", limit: 5 });
    expect(mockedCreate).not.toHaveBeenCalled();
    expect(mockedGeocode).not.toHaveBeenCalled();
  });

  it("returns 403 for a user with no Subscription row (treated as FREE) at the limit", async () => {
    mockedAuth.mockResolvedValue(fakeSession("user-1"));
    mockedSubscriptionFindUnique.mockResolvedValue(null);
    mockedCount.mockResolvedValue(5);

    const response = await POST(
      buildPostRequest({
        name: "Sixth Kundli",
        dateOfBirth: "1990-01-01",
        timeOfBirth: "10:30",
        placeOfBirth: "Bengaluru",
      }),
    );

    expect(response.status).toBe(403);
    expect(mockedCreate).not.toHaveBeenCalled();
  });

  it("allows a free user with fewer than 5 kundlis to create another", async () => {
    mockedAuth.mockResolvedValue(fakeSession("user-1"));
    mockedSubscriptionFindUnique.mockResolvedValue({ tier: "FREE" });
    mockedCount.mockResolvedValue(4);
    mockedGeocode.mockResolvedValue(null);
    mockedCreate.mockResolvedValue({ id: "k5", userId: "user-1" });

    const response = await POST(
      buildPostRequest({
        name: "Fifth Kundli",
        dateOfBirth: "1990-01-01",
        timeOfBirth: "10:30",
        placeOfBirth: "Bengaluru",
      }),
    );

    expect(response.status).toBe(201);
    expect(mockedCreate).toHaveBeenCalled();
  });

  it("premium users have no kundli limit even at or above 5 kundlis", async () => {
    mockedAuth.mockResolvedValue(fakeSession("user-1"));
    mockedSubscriptionFindUnique.mockResolvedValue({ tier: "PREMIUM" });
    mockedGeocode.mockResolvedValue(null);
    mockedCreate.mockResolvedValue({ id: "k9", userId: "user-1" });

    const response = await POST(
      buildPostRequest({
        name: "Ninth Kundli",
        dateOfBirth: "1990-01-01",
        timeOfBirth: "10:30",
        placeOfBirth: "Bengaluru",
      }),
    );

    expect(response.status).toBe(201);
    expect(mockedCount).not.toHaveBeenCalled();
    expect(mockedCreate).toHaveBeenCalled();
  });

  it("admin users have no kundli limit even when subscription row is FREE or null", async () => {
    mockedAuth.mockResolvedValue({
      user: { id: "admin-1", role: "ADMIN" },
      expires: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    });
    mockedSubscriptionFindUnique.mockResolvedValue({ tier: "FREE" });
    mockedGeocode.mockResolvedValue(null);
    mockedCreate.mockResolvedValue({ id: "k-admin", userId: "admin-1" });

    const response = await POST(
      buildPostRequest({
        name: "Admin Kundli",
        dateOfBirth: "1990-01-01",
        timeOfBirth: "10:30",
        placeOfBirth: "Bengaluru",
      }),
    );

    expect(response.status).toBe(201);
    expect(mockedCount).not.toHaveBeenCalled();
    expect(mockedCreate).toHaveBeenCalled();
  });

  // -- Concurrency regression (Task 20 review fix: TOCTOU race) ----------

  it("enforces the free-tier limit when two requests race at 4 existing kundlis", async () => {
    mockedAuth.mockResolvedValue(fakeSession("user-1"));
    mockedSubscriptionFindUnique.mockResolvedValue({ tier: "FREE" });
    mockedGeocode.mockResolvedValue(null);

    // A free user sitting at 4 kundlis — one slot left under the limit of
    // 5. Both concurrent requests below race to claim that last slot.
    const store = createConcurrencyTestStore(4);
    mockedCount.mockImplementation(store.count);
    mockedCreate.mockImplementation(store.create);
    mockedTransaction.mockImplementation(store.transaction);

    const request1 = buildPostRequest({
      name: "Fifth Kundli",
      dateOfBirth: "1990-01-01",
      timeOfBirth: "10:30",
      placeOfBirth: "Bengaluru",
    });
    const request2 = buildPostRequest({
      name: "Sixth Kundli",
      dateOfBirth: "1990-01-01",
      timeOfBirth: "10:30",
      placeOfBirth: "Bengaluru",
    });

    // Fire both requests concurrently — the double-click/retry scenario
    // from the review finding: two POSTs land while the user is at 4
    // kundlis, both racing to read the count before either inserts.
    const [response1, response2] = await Promise.all([
      POST(request1),
      POST(request2),
    ]);

    const statuses = [response1.status, response2.status].sort(
      (a, b) => a - b,
    );
    // Exactly one request wins the last slot; the other is correctly
    // rejected. Before the fix, both requests could observe `count === 4`
    // and both pass, yielding [201, 201].
    expect(statuses).toEqual([201, 403]);

    const rejected = response1.status === 403 ? response1 : response2;
    expect(await rejected.json()).toEqual({
      error: "kundli_limit_reached",
      limit: 5,
    });

    // The crux of the fix: at most 5 kundlis exist afterwards — never 6.
    expect(
      store.kundlis.filter((k) => k.userId === "user-1"),
    ).toHaveLength(5);
  });

  // -- Retry-on-serialization-failure (Task 20 review iteration 2 finding) --
  //
  // The concurrency test above models Postgres's Serializable guarantee via a
  // JS mutex that never throws, so it never exercises `isSerializationFailure`
  // or the retry loop themselves. These tests mock `$transaction` to reject
  // with a real P2034 error directly, proving the retry path itself works.

  it("retries the transaction and succeeds after a single P2034 serialization failure", async () => {
    mockedAuth.mockResolvedValue(fakeSession("user-1"));
    mockedSubscriptionFindUnique.mockResolvedValue({ tier: "FREE" });
    mockedGeocode.mockResolvedValue(null);
    mockedCreate.mockResolvedValue({ id: "k5", userId: "user-1" });

    mockedTransaction
      .mockImplementationOnce(async () => {
        throw serializationFailureError();
      })
      .mockImplementationOnce(
        async (fn: (tx: typeof prisma) => Promise<unknown>) => fn(prisma),
      );

    const response = await POST(
      buildPostRequest({
        name: "Fifth Kundli",
        dateOfBirth: "1990-01-01",
        timeOfBirth: "10:30",
        placeOfBirth: "Bengaluru",
      }),
    );

    expect(response.status).toBe(201);
    expect(mockedTransaction).toHaveBeenCalledTimes(2);
    // Geocoding happens once, outside the retry loop — a retried transaction
    // must not re-trigger the external geocode call.
    expect(mockedGeocode).toHaveBeenCalledTimes(1);
  });

  it("stops retrying and rejects once P2034 failures exceed MAX_LIMIT_CHECK_RETRIES", async () => {
    mockedAuth.mockResolvedValue(fakeSession("user-1"));
    mockedSubscriptionFindUnique.mockResolvedValue({ tier: "FREE" });
    mockedGeocode.mockResolvedValue(null);

    mockedTransaction.mockImplementation(async () => {
      throw serializationFailureError();
    });

    await expect(
      POST(
        buildPostRequest({
          name: "Fifth Kundli",
          dateOfBirth: "1990-01-01",
          timeOfBirth: "10:30",
          placeOfBirth: "Bengaluru",
        }),
      ),
    ).rejects.toMatchObject({ code: "P2034" });

    // MAX_LIMIT_CHECK_RETRIES = 3 retries after the initial attempt = 4 total.
    expect(mockedTransaction).toHaveBeenCalledTimes(4);
  });

  it("does not retry and rethrows immediately for a non-serialization-failure error", async () => {
    mockedAuth.mockResolvedValue(fakeSession("user-1"));
    mockedSubscriptionFindUnique.mockResolvedValue({ tier: "FREE" });
    mockedGeocode.mockResolvedValue(null);

    const unrelatedError = new Error("connection reset");
    mockedTransaction.mockImplementation(async () => {
      throw unrelatedError;
    });

    await expect(
      POST(
        buildPostRequest({
          name: "Fifth Kundli",
          dateOfBirth: "1990-01-01",
          timeOfBirth: "10:30",
          placeOfBirth: "Bengaluru",
        }),
      ),
    ).rejects.toBe(unrelatedError);

    expect(mockedTransaction).toHaveBeenCalledTimes(1);
  });

  it("runs the limit-check transaction with Serializable isolation", async () => {
    mockedAuth.mockResolvedValue(fakeSession("user-1"));
    mockedSubscriptionFindUnique.mockResolvedValue({ tier: "FREE" });
    mockedGeocode.mockResolvedValue(null);
    mockedCreate.mockResolvedValue({ id: "k5", userId: "user-1" });

    await POST(
      buildPostRequest({
        name: "Fifth Kundli",
        dateOfBirth: "1990-01-01",
        timeOfBirth: "10:30",
        placeOfBirth: "Bengaluru",
      }),
    );

    expect(mockedTransaction).toHaveBeenCalledWith(expect.any(Function), {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    });
  });

  // -- Admin-configurable limit (Task E: AppSettings.maxFreeKundlis) ------

  it("reads the free-tier limit from AppSettings and rejects at that number", async () => {
    mockedAuth.mockResolvedValue(fakeSession("user-1"));
    mockedSubscriptionFindUnique.mockResolvedValue({ tier: "FREE" });
    // An admin lowered the limit from 5 to 2 via /admin/settings.
    mockedAppSettingsUpsert.mockResolvedValue({ maxFreeKundlis: 2 });
    mockedCount.mockResolvedValue(2);

    const response = await POST(
      buildPostRequest({
        name: "Third Kundli",
        dateOfBirth: "1990-01-01",
        timeOfBirth: "10:30",
        placeOfBirth: "Bengaluru",
      }),
    );
    const body = await response.json();

    expect(response.status).toBe(403);
    expect(body).toEqual({ error: "kundli_limit_reached", limit: 2 });
    expect(mockedCreate).not.toHaveBeenCalled();
  });

  it("allows a free user under the admin-configured limit to create another", async () => {
    mockedAuth.mockResolvedValue(fakeSession("user-1"));
    mockedSubscriptionFindUnique.mockResolvedValue({ tier: "FREE" });
    mockedAppSettingsUpsert.mockResolvedValue({ maxFreeKundlis: 10 });
    mockedCount.mockResolvedValue(9);
    mockedGeocode.mockResolvedValue(null);
    mockedCreate.mockResolvedValue({ id: "k10", userId: "user-1" });

    const response = await POST(
      buildPostRequest({
        name: "Tenth Kundli",
        dateOfBirth: "1990-01-01",
        timeOfBirth: "10:30",
        placeOfBirth: "Bengaluru",
      }),
    );

    expect(response.status).toBe(201);
    expect(mockedAppSettingsUpsert).toHaveBeenCalledTimes(1);
    expect(mockedCreate).toHaveBeenCalled();
  });

  it("never reads AppSettings for premium users (no limit applies)", async () => {
    mockedAuth.mockResolvedValue(fakeSession("user-1"));
    mockedSubscriptionFindUnique.mockResolvedValue({ tier: "PREMIUM" });
    mockedGeocode.mockResolvedValue(null);
    mockedCreate.mockResolvedValue({ id: "k9", userId: "user-1" });

    await POST(
      buildPostRequest({
        name: "Ninth Kundli",
        dateOfBirth: "1990-01-01",
        timeOfBirth: "10:30",
        placeOfBirth: "Bengaluru",
      }),
    );

    expect(mockedAppSettingsUpsert).not.toHaveBeenCalled();
  });
});

// -- Bearer token auth (mobile, `resolveSession` fallback) -----------------
//
// `resolveSession` (unmocked here — only `auth()` is mocked) tries the
// cookie session first and only falls back to verifying an `Authorization:
// Bearer <token>` header when that's absent. These tests mock `auth()` to
// return `null` (the Expo mobile app has no cookie jar) and prove these
// routes actually authenticate — end to end, through real JWT verification
// — via a bearer token instead, which is the production surface the Expo
// app relies on (`mobile/lib/api.ts`).
describe("bearer token auth (mobile)", () => {
  const originalSecret = process.env.AUTH_SECRET;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.AUTH_SECRET = BEARER_TEST_SECRET;
    mockedAuth.mockResolvedValue(null);
    mockedSubscriptionFindUnique.mockResolvedValue(null);
    mockedCount.mockResolvedValue(0);
    mockedAppSettingsUpsert.mockResolvedValue({ maxFreeKundlis: 5 });
    mockedTransaction.mockImplementation(
      async (fn: (tx: typeof prisma) => Promise<unknown>) => fn(prisma),
    );
  });

  afterAll(() => {
    process.env.AUTH_SECRET = originalSecret;
  });

  it("GET authenticates via a valid bearer token and scopes results to that user", async () => {
    const token = await signBearerToken("user-mobile-1", "USER");
    mockedFindMany.mockResolvedValue([{ id: "k1", userId: "user-mobile-1" }]);

    const response = await GET(
      new NextRequest("http://localhost/api/kundli", {
        headers: bearerHeader(token),
      }),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(mockedFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: "user-mobile-1" } }),
    );
    expect(body).toEqual([{ id: "k1", userId: "user-mobile-1", isPublic: false }]);
  });

  it("GET returns 401 when the bearer token is expired", async () => {
    const token = await signBearerToken("user-mobile-1", "USER", -60);

    const response = await GET(
      new NextRequest("http://localhost/api/kundli", {
        headers: bearerHeader(token),
      }),
    );

    expect(response.status).toBe(401);
    expect(mockedFindMany).not.toHaveBeenCalled();
  });

  it("GET returns 401 when there is neither a cookie session nor an Authorization header", async () => {
    const response = await GET(new NextRequest("http://localhost/api/kundli"));

    expect(response.status).toBe(401);
    expect(mockedFindMany).not.toHaveBeenCalled();
  });

  it("POST creates a kundli owned by the bearer token's user", async () => {
    const token = await signBearerToken("user-mobile-2", "USER");
    mockedGeocode.mockResolvedValue(null);
    mockedCreate.mockResolvedValue({ id: "k1", userId: "user-mobile-2" });

    const response = await POST(
      buildPostRequest(
        {
          name: "Alice",
          dateOfBirth: "1990-01-01",
          timeOfBirth: "10:30",
          placeOfBirth: "Bengaluru",
        },
        bearerHeader(token),
      ),
    );
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(mockedCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ userId: "user-mobile-2" }),
      }),
    );
    expect(body.userId).toBe("user-mobile-2");
  });

  it("POST returns 403 kundli_limit_reached for a free-tier bearer-authenticated user at the limit", async () => {
    const token = await signBearerToken("user-mobile-3", "USER");
    mockedSubscriptionFindUnique.mockResolvedValue({ tier: "FREE" });
    mockedCount.mockResolvedValue(5);

    const response = await POST(
      buildPostRequest(
        {
          name: "Sixth Kundli",
          dateOfBirth: "1990-01-01",
          timeOfBirth: "10:30",
          placeOfBirth: "Bengaluru",
        },
        bearerHeader(token),
      ),
    );
    const body = await response.json();

    expect(response.status).toBe(403);
    expect(body).toEqual({ error: "kundli_limit_reached", limit: 5 });
    expect(mockedCreate).not.toHaveBeenCalled();
  });
});

describe("Moment save idempotency", () => {
  const operationKey = "moment-operation-key-1";
  const requestBody = {
    name: "Moment: 12 Mar 2031",
    dateOfBirth: "2031-03-12",
    timeOfBirth: "06:30",
    placeOfBirth: "Mumbai, India",
    latitude: 19.076,
    longitude: 72.8777,
    operationKey,
  };
  const existing = { id: "existing-moment", userId: "user-1", momentOperationKey: operationKey };

  beforeEach(() => {
    jest.clearAllMocks();
    mockedAuth.mockResolvedValue(fakeSession("user-1"));
    mockedSubscriptionFindUnique.mockResolvedValue(null);
    mockedAppSettingsUpsert.mockResolvedValue({ maxFreeKundlis: 5 });
    mockedCount.mockResolvedValue(0);
    mockedTransaction.mockImplementation(async (fn: (tx: typeof prisma) => unknown) => fn(prisma));
  });

  it("returns the committed kundli before another free-limit check on an idempotent replay", async () => {
    mockedFindUnique.mockResolvedValue(existing);
    mockedCount.mockResolvedValue(5);
    const response = await POST(buildPostRequest(requestBody));
    expect(response.status).toBe(200);
    expect((await response.json()).id).toBe("existing-moment");
    expect(mockedCreate).not.toHaveBeenCalled();
    expect(mockedTransaction).not.toHaveBeenCalled();
  });

  it("recovers the original creation after a unique operation-key conflict following an ambiguous response", async () => {
    mockedFindUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(existing);
    mockedCreate.mockRejectedValue({ code: "P2002" });
    const response = await POST(buildPostRequest(requestBody));
    expect(response.status).toBe(200);
    expect((await response.json()).id).toBe("existing-moment");
    expect(mockedCreate).toHaveBeenCalledTimes(1);
  });
});
