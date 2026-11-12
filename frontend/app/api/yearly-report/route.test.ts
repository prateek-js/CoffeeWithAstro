/**
 * Unit tests for the yearly report proxy route, mirroring the Jaimini
 * reading proxy test: the route mints a backend token and forwards it as
 * the outbound Authorization header, returns 401 without calling FastAPI
 * when there is no session, and passes upstream statuses through verbatim.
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

import { POST } from "./route";

const mockedAuth = auth as unknown as jest.Mock;
const mockedGetBackendToken = getBackendToken as jest.Mock;

function makeRequest(body: unknown, origin = "http://localhost:3000") {
  return new NextRequest("http://localhost:3000/api/yearly-report", {
    method: "POST",
    headers: { "content-type": "application/json", origin },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

const VALID_BODY = { kundli_id: "k-1", year: 2026 };

describe("POST /api/yearly-report", () => {
  let mockedFetch: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockedFetch = jest.fn().mockResolvedValue({
      status: 200,
      json: async () => ({ degraded: false, highlights: [] }),
    });
    global.fetch = mockedFetch as unknown as typeof fetch;

    mockedAuth.mockResolvedValue({
      user: { id: "user-1", role: "USER" },
      expires: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    });
    mockedGetBackendToken.mockResolvedValue("minted-backend-token");
  });

  it("returns 401 and never calls FastAPI when there is no session", async () => {
    mockedAuth.mockResolvedValue(null);
    mockedGetBackendToken.mockResolvedValue(null);

    const response = await POST(makeRequest(VALID_BODY));

    expect(response.status).toBe(401);
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("forwards the bearer token and JSON body to FastAPI", async () => {
    await POST(makeRequest(VALID_BODY));

    expect(mockedFetch).toHaveBeenCalledTimes(1);
    const [url, init] = mockedFetch.mock.calls[0];
    expect(url).toContain("/yearly-report");
    expect(init.headers.Authorization).toBe("Bearer minted-backend-token");
    expect(JSON.parse(init.body)).toEqual(VALID_BODY);
  });

  it("passes upstream status codes through verbatim (402 quota)", async () => {
    mockedFetch.mockResolvedValueOnce({
      status: 402,
      json: async () => ({ error: "quota_exhausted" }),
    });

    const response = await POST(makeRequest(VALID_BODY));

    expect(response.status).toBe(402);
    expect(await response.json()).toEqual({ error: "quota_exhausted" });
  });

  it("passes upstream 403/404/422 through verbatim", async () => {
    for (const status of [403, 404, 422]) {
      mockedFetch.mockResolvedValueOnce({
        status,
        json: async () => ({ detail: `upstream-${status}` }),
      });

      const response = await POST(makeRequest(VALID_BODY));

      expect(response.status).toBe(status);
      expect(await response.json()).toEqual({ detail: `upstream-${status}` });
    }
  });

  it("returns 422 when the body is not parseable JSON", async () => {
    const response = await POST(makeRequest("not-json{"));

    expect(response.status).toBe(422);
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("returns 502 when FastAPI is unreachable", async () => {
    mockedFetch.mockRejectedValueOnce(new Error("connection refused"));

    const response = await POST(makeRequest(VALID_BODY));

    expect(response.status).toBe(502);
  });

  it("rejects cross-origin requests before doing any work", async () => {
    const response = await POST(makeRequest(VALID_BODY, "https://evil.example"));

    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(mockedFetch).not.toHaveBeenCalled();
  });
});
