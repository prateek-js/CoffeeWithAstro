/**
 * Route-level tests for POST /oauth/register (RFC 7591 dynamic client
 * registration, TASK-053 Phase 2).
 *
 * `@/lib/prisma` is mocked (the repo's standard route-test pattern);
 * validation-rule coverage lives in lib/oauth.test.ts, so these exercise
 * the handler: anonymous access, rate limiting, redirect-URI validation
 * mapped to invalid_redirect_uri, and the RFC 7591 response shape
 * (client_id, no client_secret — public PKCE clients only).
 */
import { NextRequest } from "next/server";

jest.mock("@/lib/prisma", () => ({
  prisma: {
    oauthClient: {
      create: jest.fn(),
    },
  },
}));

import { prisma } from "@/lib/prisma";

import { POST } from "./route";

const mockedCreate = prisma.oauthClient.create as jest.Mock;

const ORIGINAL_ENV = process.env;

function buildRequest(body: unknown, headers: Record<string, string> = {}) {
  return new NextRequest("http://localhost/oauth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

describe("POST /oauth/register", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...ORIGINAL_ENV };
    mockedCreate.mockImplementation(async ({ data }) => ({
      id: "client-new",
      createdAt: new Date("2026-11-06T00:00:00Z"),
      ...data,
    }));
  });

  afterAll(() => {
    process.env = ORIGINAL_ENV;
  });

  it("creates a public client from valid metadata", async () => {
    const response = await POST(
      buildRequest({
        client_name: "Claude Desktop",
        redirect_uris: ["https://claude.ai/callback", "http://localhost:54321/cb"],
      }),
    );

    expect(response.status).toBe(201);
    expect(mockedCreate).toHaveBeenCalledWith({
      data: {
        name: "Claude Desktop",
        redirectUris: ["https://claude.ai/callback", "http://localhost:54321/cb"],
      },
    });
    const body = await response.json();
    expect(body.client_id).toBe("client-new");
    expect(body.client_name).toBe("Claude Desktop");
    expect(body.redirect_uris).toEqual(["https://claude.ai/callback", "http://localhost:54321/cb"]);
    expect(body.token_endpoint_auth_method).toBe("none");
    expect(body.client_secret).toBeUndefined();
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("registers without any session (open registration)", async () => {
    const response = await POST(
      buildRequest(
        { client_name: "X", redirect_uris: ["https://x.co/cb"] },
        { "x-forwarded-for": "203.0.113.30" },
      ),
    );
    expect(response.status).toBe(201);
    expect(mockedCreate).toHaveBeenCalledTimes(1);
  });

  it("maps bad redirect URIs to 400 invalid_redirect_uri", async () => {
    const response = await POST(
      buildRequest({ client_name: "X", redirect_uris: ["http://evil.com/cb"] }),
    );
    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error).toBe("invalid_redirect_uri");
    expect(mockedCreate).not.toHaveBeenCalled();
  });

  it("maps invalid metadata to 400 invalid_redirect_uri (missing client_name, empty uris)", async () => {
    for (const body of [
      { redirect_uris: ["https://x.co/cb"] },
      { client_name: "X", redirect_uris: [] },
      {},
    ]) {
      const response = await POST(buildRequest(body));
      expect(response.status).toBe(400);
      const json = await response.json();
      expect(json.error).toBe("invalid_redirect_uri");
    }
    expect(mockedCreate).not.toHaveBeenCalled();
  });

  it("returns 400 for a non-JSON body", async () => {
    const response = new NextRequest("http://localhost/oauth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "not-json{",
    });
    const result = await POST(response);
    expect(result.status).toBe(400);
  });

  it("rate-limits bursts from one IP with 429", async () => {
    const headers = { "x-forwarded-for": "203.0.113.9" };
    let last: Response | undefined;
    for (let i = 0; i < 12; i += 1) {
      last = await POST(buildRequest({ client_name: `X${i}`, redirect_uris: ["https://x.co/cb"] }, headers));
    }
    expect(last?.status).toBe(429);
    const body = await last?.json();
    expect(body.error).toBe("rate_limited");
    expect(last?.headers.get("retry-after")).toBeTruthy();
  });

  it("rate-limit keys are per-IP (two IPs do not share a budget)", async () => {
    for (let i = 0; i < 12; i += 1) {
      await POST(buildRequest({ client_name: `A${i}`, redirect_uris: ["https://x.co/cb"] }, { "x-forwarded-for": "203.0.113.10" }));
    }
    const otherIp = await POST(
      buildRequest({ client_name: "B", redirect_uris: ["https://x.co/cb"] }, { "x-forwarded-for": "203.0.113.11" }),
    );
    expect(otherIp.status).toBe(201);
  });

  it("a spoofed leading x-forwarded-for entry does not bypass the limit", async () => {
    let last: Response | undefined;
    for (let i = 0; i < 12; i += 1) {
      last = await POST(
        buildRequest(
          { client_name: `S${i}`, redirect_uris: ["https://x.co/cb"] },
          { "x-forwarded-for": `198.51.100.${i}, 203.0.113.40` },
        ),
      );
    }
    expect(last?.status).toBe(429);
  });
});
