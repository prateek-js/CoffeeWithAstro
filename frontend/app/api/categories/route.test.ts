/**
 * Unit tests for the categories proxy route. Mirrors
 * `app/api/condition-types/route.test.ts`'s conventions (GET-only proxy,
 * no ownership check to test).
 */
jest.mock("@/auth", () => ({
  auth: jest.fn(),
}));

jest.mock("@/lib/backend-token", () => ({
  getBackendToken: jest.fn(),
}));

import { auth } from "@/auth";
import { getBackendToken } from "@/lib/backend-token";

import { GET } from "./route";

const mockedAuth = auth as unknown as jest.Mock;
const mockedGetBackendToken = getBackendToken as jest.Mock;

function fakeSession(userId: string) {
  return {
    user: { id: userId, role: "USER" },
    expires: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  } as never;
}

describe("GET /api/categories", () => {
  let mockedFetch: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockedFetch = jest.fn().mockResolvedValue({
      status: 200,
      json: async () => [{ id: "1", name: "Career", slug: "career" }],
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

  it("mints a backend token and forwards it as the outbound Authorization header", async () => {
    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(mockedGetBackendToken).toHaveBeenCalledWith(
      expect.objectContaining({ user: expect.objectContaining({ id: "user-1" }) }),
    );
    expect(mockedFetch).toHaveBeenCalledWith(
      expect.stringContaining("/categories"),
      expect.objectContaining({ headers: { Authorization: "Bearer minted-backend-token" } }),
    );
    expect(body).toEqual([{ id: "1", name: "Career", slug: "career" }]);
  });

  it("returns 502 when FastAPI is unreachable", async () => {
    mockedFetch.mockRejectedValue(new Error("network error"));

    const response = await GET();

    expect(response.status).toBe(502);
  });
});
