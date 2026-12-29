/**
 * Unit tests for `mintAgentTokenForGrant` (TASK-053, Phase 2).
 *
 * The minted token is verified with `jose`'s `jwtVerify` directly, checking
 * the exact claim shape `backend/app/agent_auth.py::verify_agent_token`
 * requires (aud "cwa-agent", sub, scope, client_id, grant_id, iat, exp
 * ~1h) — this is the interop contract between the Next.js OAuth server and
 * the FastAPI agent endpoints.
 */
import { jwtVerify } from "jose";

import {
  AGENT_AUDIENCE,
  AGENT_TOKEN_TTL_SECONDS,
  mintAgentTokenForGrant,
} from "./agent-token";

const TEST_SECRET = "test-agent-token-secret-for-frontend-tests";
const OTHER_SECRET = "a-completely-different-web-auth-secret";

async function verify(token: string, secret = TEST_SECRET) {
  const { payload } = await jwtVerify(token, new TextEncoder().encode(secret), {
    algorithms: ["HS256"],
    audience: AGENT_AUDIENCE,
  });
  return payload;
}

describe("mintAgentTokenForGrant", () => {
  const ORIGINAL_ENV = process.env;

  beforeEach(() => {
    jest.resetModules();
    process.env = { ...ORIGINAL_ENV, AGENT_TOKEN_SECRET: TEST_SECRET };
    delete process.env.AUTH_SECRET;
    delete process.env.NEXTAUTH_SECRET;
  });

  afterAll(() => {
    process.env = ORIGINAL_ENV;
  });

  it("mints a token with the backend's exact claim shape and ~1h expiry", async () => {
    const beforeSeconds = Math.floor(Date.now() / 1000);

    const token = await mintAgentTokenForGrant({
      userId: "user-1",
      clientId: "client-1",
      grantId: "grant-1",
      scopes: ["chat", "charts:read"],
    });

    const payload = await verify(token);
    expect(payload.aud).toBe("cwa-agent");
    expect(payload.sub).toBe("user-1");
    expect(payload.client_id).toBe("client-1");
    expect(payload.grant_id).toBe("grant-1");
    // Backend mints sorted(set(scopes)) joined by spaces.
    expect(payload.scope).toBe("charts:read chat");
    const exp = payload.exp as number;
    const iat = payload.iat as number;
    expect(exp - iat).toBe(AGENT_TOKEN_TTL_SECONDS);
    expect(exp).toBeLessThanOrEqual(beforeSeconds + AGENT_TOKEN_TTL_SECONDS + 5);
  });

  it("rejects unknown scopes (backend's mint_agent_token contract)", async () => {
    await expect(
      mintAgentTokenForGrant({
        userId: "user-1",
        clientId: "client-1",
        grantId: "grant-1",
        scopes: ["chat", "admin"],
      }),
    ).rejects.toThrow(/Unknown agent scope/);
  });

  it("rejects an empty scope list", async () => {
    await expect(
      mintAgentTokenForGrant({
        userId: "user-1",
        clientId: "client-1",
        grantId: "grant-1",
        scopes: [],
      }),
    ).rejects.toThrow(/at least one scope/);
  });

  it("deduplicates scopes", async () => {
    const token = await mintAgentTokenForGrant({
      userId: "user-1",
      clientId: "client-1",
      grantId: "grant-1",
      scopes: ["chat", "chat", "readings:read"],
    });
    const payload = await verify(token);
    expect(payload.scope).toBe("chat readings:read");
  });

  it("marks an integration token and permits its explicitly granted write scope", async () => {
    const token = await mintAgentTokenForGrant({
      userId: "integration-1",
      clientId: "client-1",
      grantId: "grant-1",
      scopes: ["charts:write"],
      accountKind: "INTEGRATION",
    });

    const payload = await verify(token);
    expect(payload.account_kind).toBe("INTEGRATION");
    expect(payload.scope).toBe("charts:write");
  });

  it("omits account_kind from legacy personal read-only tokens", async () => {
    const token = await mintAgentTokenForGrant({
      userId: "user-1",
      clientId: "client-1",
      grantId: "grant-1",
      scopes: ["charts:read"],
    });

    expect(await verify(token)).not.toHaveProperty("account_kind");
  });

  it.each(["charts:write", "questions:write", "charts:delete"])(
    "rejects personal-account minting of %s",
    async (scope) => {
      await expect(
        mintAgentTokenForGrant({
          userId: "user-1",
          clientId: "client-1",
          grantId: "grant-1",
          scopes: [scope],
        }),
      ).rejects.toThrow(/only enabled integration accounts/i);
    },
  );

  it("throws when AGENT_TOKEN_SECRET is not configured (fail closed)", async () => {
    delete process.env.AGENT_TOKEN_SECRET;
    await expect(
      mintAgentTokenForGrant({
        userId: "user-1",
        clientId: "client-1",
        grantId: "grant-1",
        scopes: ["chat"],
      }),
    ).rejects.toThrow(/AGENT_TOKEN_SECRET/);
  });

  it("refuses to mint with a secret equal to AUTH_SECRET (token-type isolation)", async () => {
    process.env.AUTH_SECRET = TEST_SECRET;
    await expect(
      mintAgentTokenForGrant({
        userId: "user-1",
        clientId: "client-1",
        grantId: "grant-1",
        scopes: ["chat"],
      }),
    ).rejects.toThrow(/must differ from AUTH_SECRET/);
  });

  it("refuses to mint with a secret equal to NEXTAUTH_SECRET", async () => {
    process.env.NEXTAUTH_SECRET = TEST_SECRET;
    await expect(
      mintAgentTokenForGrant({
        userId: "user-1",
        clientId: "client-1",
        grantId: "grant-1",
        scopes: ["chat"],
      }),
    ).rejects.toThrow(/must differ from AUTH_SECRET/);
  });

  it("mints with a distinct agent secret and honors a custom TTL", async () => {
    process.env.AUTH_SECRET = OTHER_SECRET;
    const token = await mintAgentTokenForGrant({
      userId: "user-1",
      clientId: "client-1",
      grantId: "grant-1",
      scopes: ["chat"],
      expiresInSeconds: 120,
    });
    const payload = await verify(token);
    expect((payload.exp as number) - (payload.iat as number)).toBe(120);
  });
});
