import { createHmac } from "node:crypto";

import {
  clearCredentialLoginThrottle,
  normalizeOperatorLogin,
  pruneExpiredCredentialLoginThrottles,
  recordCredentialLoginFailure,
  type CredentialThrottleRequest,
  type LoginThrottleDb,
} from "./credential-login-throttle";
import {
  clearIntegrationLoginThrottle,
  integrationLoginThrottled,
  recordIntegrationLoginFailure,
  trustedIntegrationNetworkKey,
} from "./integration-login-throttle";

const SECRET = "task82-local-throttle-secret";
const NOW = new Date("2030-02-01T00:00:00.000Z");

function digest(namespace: string, domain: string, identity: string) {
  return createHmac("sha256", SECRET).update(`${namespace}:${domain}:${identity}`).digest("hex");
}

function request(namespace: "integration-login:v1" | "admin-login:v1", login: string, networkKey?: string): CredentialThrottleRequest {
  return { namespace, identity: { kind: "named", canonicalLogin: login }, networkKey };
}

function sqlValues(argument: unknown): string[] {
  if (typeof argument !== "object" || argument === null || !("values" in argument)) {
    return [];
  }
  const values = argument.values;
  return Array.isArray(values) ? values.filter((value): value is string => typeof value === "string") : [];
}

function database() {
  const query = jest.fn().mockResolvedValue([]);
  const execute = jest.fn().mockResolvedValue(0);
  return {
    db: { $queryRaw: query, $executeRaw: execute } as unknown as LoginThrottleDb,
    query,
    execute,
  };
}

describe("shared credential throttling", () => {
  beforeEach(() => {
    process.env.INTEGRATION_LOGIN_THROTTLE_SECRET = SECRET;
    delete process.env.ADMIN_UI_USERNAME;
    delete process.env.INTEGRATION_AUTH_TRUST_PROXY;
  });

  afterAll(() => {
    delete process.env.INTEGRATION_LOGIN_THROTTLE_SECRET;
    delete process.env.ADMIN_UI_USERNAME;
    delete process.env.INTEGRATION_AUTH_TRUST_PROXY;
  });

  it("normalizes canonical operator logins and reserves the legacy username", () => {
    expect(normalizeOperatorLogin("  Ops.Admin_01  ")).toBe("ops.admin_01");
    for (const value of ["", " ", "ab", ".starts-dot", "Alice Ops", "AOperator@", "operator😀", "a".repeat(65)]) {
      expect(normalizeOperatorLogin(value)).toBeNull();
    }
    process.env.ADMIN_UI_USERNAME = "  Legacy.Admin  ";
    const { isReservedLegacyOperatorLogin } = jest.requireActual<typeof import("./credential-login-throttle")>(
      "./credential-login-throttle",
    );
    expect(isReservedLegacyOperatorLogin("legacy.admin")).toBe(true);
    expect(isReservedLegacyOperatorLogin("another.operator")).toBe(false);
  });

  it("preserves the legacy hash namespace and isolates the admin namespace", async () => {
    const { db, execute } = database();
    const identity = "Ops.integration";
    const networkKey = "203.0.113.77";
    await clearCredentialLoginThrottle(db, request("integration-login:v1", identity, networkKey));
    expect(sqlValues(execute.mock.calls[0][1])).toEqual([
      digest("integration-login:v1", "login", identity.toLowerCase()),
      digest("integration-login:v1", "network", networkKey),
    ]);
    await clearCredentialLoginThrottle(db, request("admin-login:v1", identity, networkKey));
    expect(sqlValues(execute.mock.calls[1][1])).toEqual([
      digest("admin-login:v1", "login", identity.toLowerCase()),
      digest("admin-login:v1", "network", networkKey),
    ]);
  });

  it("preserves verbatim legacy identity hashing in every legacy wrapper", async () => {
    const identity = " Ops.Integration ";
    const expected = digest("integration-login:v1", "login", identity);
    expect(expected).not.toBe(digest("integration-login:v1", "login", "ops.integration"));

    const lookup = database();
    await integrationLoginThrottled(lookup.db, identity, NOW);
    expect(sqlValues(lookup.query.mock.calls[0][1])).toEqual([expected]);

    const failure = database();
    await recordIntegrationLoginFailure(failure.db, identity, NOW);
    expect(failure.query.mock.calls[0][1]).toBe(expected);

    const clearing = database();
    await clearIntegrationLoginThrottle(clearing.db, identity);
    expect(sqlValues(clearing.execute.mock.calls[0][1])).toEqual([expected]);
  });

  it("test_unknown_bucket_is_bounded_and_live_locks_survive_pruning", async () => {
    const { db, query, execute } = database();
    process.env.INTEGRATION_LOGIN_FAILURE_LIMIT = "2";
    for (let attempt = 0; attempt < 20; attempt += 1) {
      await recordCredentialLoginFailure(
        db,
        { namespace: "admin-login:v1", identity: { kind: "unknown" } },
        NOW,
      );
    }
    const keys = query.mock.calls.map((call) => call[1]);
    expect(keys).toHaveLength(20);
    expect(new Set(keys)).toEqual(new Set([digest("admin-login:v1", "login", "__unknown__")]));
    expect(keys.every((key) => typeof key === "string" && key.length === 64)).toBe(true);
    await pruneExpiredCredentialLoginThrottles(db, NOW);
    const sql = (execute.mock.calls.at(-1)?.[0] as TemplateStringsArray).join(" ");
    expect(sql).toContain('WHERE "expiresAt" <=');
    expect(sql).toContain('AND ("lockedUntil" IS NULL OR "lockedUntil" <= ');
    delete process.env.INTEGRATION_LOGIN_FAILURE_LIMIT;
  });

  it("does not trust client-supplied proxy headers by default", () => {
    expect(trustedIntegrationNetworkKey()).toBeUndefined();
  });
});
