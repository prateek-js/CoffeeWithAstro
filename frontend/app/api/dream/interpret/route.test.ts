/**
 * Unit tests for the Dream Interpreter proxy route (TASK-010), mirroring
 * the chart-proxy test pattern: (a) it mints a backend token via
 * `getBackendToken` and forwards it as the outbound `Authorization: Bearer`
 * header on the FastAPI call, and (b) it returns 401 without minting a
 * token or calling FastAPI at all when there is no authenticated session.
 * Upstream statuses (402 quota, 422 validation) pass through verbatim.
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

function fakeSession(userId: string) {
  return {
    user: { id: userId, role: "USER" },
    expires: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  } as never;
}

function makeRequest(body: unknown) {
  return new NextRequest("http://localhost:3000/api/dream/interpret", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: "http://localhost:3000",
    },
    body: JSON.stringify(body),
  });
}

const VALID_BODY = {
  dream_text: "I dreamed I was climbing a mountain made of coffee beans.",
  dream_datetime: "2026-09-09T16:30:00Z",
  location: "Delhi, India",
};

describe("POST /api/dream/interpret", () => {
  let mockedFetch: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockedFetch = jest.fn().mockResolvedValue({
      status: 200,
      json: async () => ({
        yama: { yama_number: 3 },
        interpretation: "ok",
        omens: [],
        remedy: null,
        kundli_enriched: false,
        free_questions_remaining: 9,
        token_balance: 0,
      }),
    });
    global.fetch = mockedFetch as unknown as typeof fetch;

    mockedAuth.mockResolvedValue(fakeSession("user-1"));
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
    expect(url).toContain("/dream/interpret");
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

  it("returns 422 when the body is not parseable JSON", async () => {
    const request = new NextRequest("http://localhost:3000/api/dream/interpret", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3000",
      },
      body: "not-json{",
    });

    const response = await POST(request);

    expect(response.status).toBe(422);
    expect(mockedFetch).not.toHaveBeenCalled();
  });
});
