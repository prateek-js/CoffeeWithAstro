/**
 * Unit tests for the public credit-pack list proxy route (Task G). Mirrors
 * `app/api/subscription/plans/route.test.ts`'s conventions — this route is
 * also deliberately unauthenticated (backs the token-purchase modal, which
 * renders for logged-out visitors too).
 */
import { GET } from "./route";

describe("GET /api/subscription/credit-packs", () => {
  let mockedFetch: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockedFetch = jest.fn().mockResolvedValue({
      status: 200,
      json: async () => [
        {
          id: "pack-500",
          label: "Starter",
          credits: 500,
          bonus: 0,
          price_in_rupees: 1000,
          active: true,
        },
      ],
    });
    global.fetch = mockedFetch as unknown as typeof fetch;
  });

  it("calls FastAPI's public credit-packs endpoint with no Authorization header", async () => {
    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(mockedFetch).toHaveBeenCalledWith(
      expect.stringContaining("/subscription/credit-packs"),
    );
    expect(body).toEqual([
      expect.objectContaining({ id: "pack-500", credits: 500 }),
    ]);
  });

  it("returns 502 when FastAPI is unreachable", async () => {
    mockedFetch.mockRejectedValue(new Error("network error"));

    const response = await GET();

    expect(response.status).toBe(502);
  });

  it("passes through the upstream status code", async () => {
    mockedFetch.mockResolvedValue({
      status: 503,
      json: async () => ({ error: "service_unavailable" }),
    });

    const response = await GET();

    expect(response.status).toBe(503);
  });
});
