/**
 * Unit tests for the rule collection proxy route, focused on the same two
 * things `app/api/chart/[id]/route.test.ts` verifies: (a) it mints a
 * backend token via `getBackendToken` and forwards it as the outbound
 * `Authorization: Bearer` header, and (b) it returns 401 without minting a
 * token or calling FastAPI at all when there is no authenticated session.
 * Also verifies the upstream response body/status is passed through
 * unchanged (rule visibility/ownership is FastAPI's business logic).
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

import { GET, POST } from "./route";

const mockedAuth = auth as unknown as jest.Mock;
const mockedGetBackendToken = getBackendToken as jest.Mock;

function fakeSession(userId: string) {
  return {
    user: { id: userId, role: "USER" },
    expires: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  } as never;
}

function buildPostRequest(body: unknown) {
  return new NextRequest("http://localhost/api/rules", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
  });
}

describe("GET /api/rules", () => {
  let mockedFetch: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockedFetch = jest.fn().mockResolvedValue({
      status: 200,
      json: async () => [{ id: "rule-1" }],
    });
    global.fetch = mockedFetch as unknown as typeof fetch;

    mockedAuth.mockResolvedValue(fakeSession("user-1"));
    mockedGetBackendToken.mockResolvedValue("minted-backend-token");
  });

  it("returns 401 and never mints a token or calls FastAPI when there is no session", async () => {
    mockedAuth.mockResolvedValue(null);
    mockedGetBackendToken.mockResolvedValue(null);

    const response = await GET();

    expect(response.status).toBe(401);
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("mints a backend token via getBackendToken and forwards it as the outbound Authorization header", async () => {
    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(mockedGetBackendToken).toHaveBeenCalledWith(
      expect.objectContaining({ user: expect.objectContaining({ id: "user-1" }) }),
    );
    expect(mockedFetch).toHaveBeenCalledWith(
      expect.stringContaining("/rules"),
      expect.objectContaining({ headers: { Authorization: "Bearer minted-backend-token" } }),
    );
    expect(body).toEqual([{ id: "rule-1" }]);
  });

  it("passes through a non-200 upstream status unchanged (e.g. FastAPI down)", async () => {
    mockedFetch.mockResolvedValue({ status: 500, json: async () => ({ error: "server_error" }) });

    const response = await GET();

    expect(response.status).toBe(500);
  });

  it("returns 502 when FastAPI is unreachable", async () => {
    mockedFetch.mockRejectedValue(new Error("network error"));

    const response = await GET();

    expect(response.status).toBe(502);
  });
});

describe("POST /api/rules", () => {
  let mockedFetch: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockedFetch = jest.fn().mockResolvedValue({
      status: 201,
      json: async () => ({ id: "rule-1" }),
    });
    global.fetch = mockedFetch as unknown as typeof fetch;

    mockedAuth.mockResolvedValue(fakeSession("user-1"));
    mockedGetBackendToken.mockResolvedValue("minted-backend-token");
  });

  it("returns 401 and never mints a token or calls FastAPI when there is no session", async () => {
    mockedAuth.mockResolvedValue(null);
    mockedGetBackendToken.mockResolvedValue(null);

    const response = await POST(buildPostRequest({}));

    expect(response.status).toBe(401);
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("forwards the request body and Authorization header to FastAPI's POST /rules", async () => {
    const payload = {
      name: "Test rule",
      category_id: null,
      condition_tree: { type: "AND", children: [] },
      sentiment: "positive",
      strength: 5,
      summary: "A test rule",
    };

    const response = await POST(buildPostRequest(payload));
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(mockedFetch).toHaveBeenCalledWith(
      expect.stringContaining("/rules"),
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({ Authorization: "Bearer minted-backend-token" }),
        body: JSON.stringify(payload),
      }),
    );
    expect(body).toEqual({ id: "rule-1" });
  });

  it("returns 400 for an unparsable request body without calling FastAPI", async () => {
    const request = new NextRequest("http://localhost/api/rules", {
      method: "POST",
      body: "not json",
      headers: { "Content-Type": "application/json" },
    });

    const response = await POST(request);

    expect(response.status).toBe(400);
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("passes through FastAPI's validation error status (422) unchanged", async () => {
    mockedFetch.mockResolvedValue({
      status: 422,
      json: async () => ({ detail: "validation error" }),
    });

    const response = await POST(buildPostRequest({}));

    expect(response.status).toBe(422);
  });
});
