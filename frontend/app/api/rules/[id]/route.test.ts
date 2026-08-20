/**
 * Unit tests for the rule item proxy route. Mirrors
 * `app/api/chart/[id]/route.test.ts` and `app/api/rules/route.test.ts`'s
 * conventions: mocked `auth`/`getBackendToken`/`fetch`, asserting the
 * backend-token bearer header is forwarded, 401 is returned without
 * minting a token or calling FastAPI when there is no session, and that
 * FastAPI's response status (notably 403 for a rule that exists but isn't
 * visible to the caller — see Task 13's "Existence-leak design decision")
 * is passed through unchanged rather than being remapped.
 */
import { NextRequest } from "next/server";

jest.mock("@/auth", () => ({
  auth: jest.fn(),
}));

jest.mock("@/lib/backend-token", () => ({
  getBackendToken: jest.fn(),
}));

import { auth } from "@/auth";
import { getBackendToken } from "@/lib/backend-token";

import { DELETE, GET, PATCH } from "./route";

const mockedAuth = auth as unknown as jest.Mock;
const mockedGetBackendToken = getBackendToken as jest.Mock;

function fakeSession(userId: string) {
  return {
    user: { id: userId, role: "USER" },
    expires: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  } as never;
}

function routeParams(id: string) {
  return { params: Promise.resolve({ id }) };
}

describe("GET /api/rules/[id]", () => {
  let mockedFetch: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockedFetch = jest.fn().mockResolvedValue({
      status: 200,
      json: async () => ({ id: "rule-1" }),
    });
    global.fetch = mockedFetch as unknown as typeof fetch;

    mockedAuth.mockResolvedValue(fakeSession("user-1"));
    mockedGetBackendToken.mockResolvedValue("minted-backend-token");
  });

  it("returns 401 and never mints a token or calls FastAPI when there is no session", async () => {
    mockedAuth.mockResolvedValue(null);
    mockedGetBackendToken.mockResolvedValue(null);

    const response = await GET(
      new NextRequest("http://localhost/api/rules/rule-1"),
      routeParams("rule-1"),
    );

    expect(response.status).toBe(401);
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("mints a backend token and forwards it as the outbound Authorization header to GET /rules/{id}", async () => {
    const response = await GET(
      new NextRequest("http://localhost/api/rules/rule-1"),
      routeParams("rule-1"),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(mockedGetBackendToken).toHaveBeenCalledWith(
      expect.objectContaining({ user: expect.objectContaining({ id: "user-1" }) }),
    );
    expect(mockedFetch).toHaveBeenCalledWith(
      expect.stringContaining("/rules/rule-1"),
      expect.objectContaining({ headers: { Authorization: "Bearer minted-backend-token" } }),
    );
    expect(body).toEqual({ id: "rule-1" });
  });

  it("passes through FastAPI's 403 unchanged for a rule that exists but isn't visible to the caller", async () => {
    mockedFetch.mockResolvedValue({ status: 403, json: async () => ({ detail: "forbidden" }) });

    const response = await GET(
      new NextRequest("http://localhost/api/rules/someone-elses-rule"),
      routeParams("someone-elses-rule"),
    );

    expect(response.status).toBe(403);
  });

  it("passes through FastAPI's 404 unchanged for a genuinely missing rule", async () => {
    mockedFetch.mockResolvedValue({ status: 404, json: async () => ({ detail: "not found" }) });

    const response = await GET(
      new NextRequest("http://localhost/api/rules/does-not-exist"),
      routeParams("does-not-exist"),
    );

    expect(response.status).toBe(404);
  });
});

describe("PATCH /api/rules/[id]", () => {
  let mockedFetch: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockedFetch = jest.fn().mockResolvedValue({
      status: 200,
      json: async () => ({ id: "rule-1", name: "Updated" }),
    });
    global.fetch = mockedFetch as unknown as typeof fetch;

    mockedAuth.mockResolvedValue(fakeSession("user-1"));
    mockedGetBackendToken.mockResolvedValue("minted-backend-token");
  });

  function buildPatchRequest(body: unknown) {
    return new NextRequest("http://localhost/api/rules/rule-1", {
      method: "PATCH",
      body: JSON.stringify(body),
      headers: { "Content-Type": "application/json" },
    });
  }

  it("returns 401 and never mints a token or calls FastAPI when there is no session", async () => {
    mockedAuth.mockResolvedValue(null);
    mockedGetBackendToken.mockResolvedValue(null);

    const response = await PATCH(buildPatchRequest({ name: "x" }), routeParams("rule-1"));

    expect(response.status).toBe(401);
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("forwards the request body and Authorization header to FastAPI's PATCH /rules/{id}", async () => {
    const response = await PATCH(buildPatchRequest({ name: "Updated" }), routeParams("rule-1"));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(mockedFetch).toHaveBeenCalledWith(
      expect.stringContaining("/rules/rule-1"),
      expect.objectContaining({
        method: "PATCH",
        headers: expect.objectContaining({ Authorization: "Bearer minted-backend-token" }),
        body: JSON.stringify({ name: "Updated" }),
      }),
    );
    expect(body).toEqual({ id: "rule-1", name: "Updated" });
  });

  it("passes through FastAPI's 403 unchanged for a non-owner editing another user's rule", async () => {
    mockedFetch.mockResolvedValue({ status: 403, json: async () => ({ detail: "forbidden" }) });

    const response = await PATCH(buildPatchRequest({ name: "x" }), routeParams("rule-1"));

    expect(response.status).toBe(403);
  });
});

describe("DELETE /api/rules/[id]", () => {
  let mockedFetch: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockedFetch = jest.fn().mockResolvedValue({ status: 204, json: async () => null });
    global.fetch = mockedFetch as unknown as typeof fetch;

    mockedAuth.mockResolvedValue(fakeSession("user-1"));
    mockedGetBackendToken.mockResolvedValue("minted-backend-token");
  });

  it("returns 401 and never mints a token or calls FastAPI when there is no session", async () => {
    mockedAuth.mockResolvedValue(null);
    mockedGetBackendToken.mockResolvedValue(null);

    const response = await DELETE(
      new NextRequest("http://localhost/api/rules/rule-1", { method: "DELETE" }),
      routeParams("rule-1"),
    );

    expect(response.status).toBe(401);
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("forwards the Authorization header to FastAPI's DELETE /rules/{id} and returns 204", async () => {
    const response = await DELETE(
      new NextRequest("http://localhost/api/rules/rule-1", { method: "DELETE" }),
      routeParams("rule-1"),
    );

    expect(response.status).toBe(204);
    expect(mockedFetch).toHaveBeenCalledWith(
      expect.stringContaining("/rules/rule-1"),
      expect.objectContaining({
        method: "DELETE",
        headers: { Authorization: "Bearer minted-backend-token" },
      }),
    );
  });

  it("passes through FastAPI's 403 unchanged for a non-owner deleting another user's rule", async () => {
    mockedFetch.mockResolvedValue({ status: 403, json: async () => ({ detail: "forbidden" }) });

    const response = await DELETE(
      new NextRequest("http://localhost/api/rules/rule-1", { method: "DELETE" }),
      routeParams("rule-1"),
    );

    expect(response.status).toBe(403);
  });
});
