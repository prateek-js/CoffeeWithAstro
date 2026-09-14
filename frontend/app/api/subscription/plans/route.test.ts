/**
 * Unit tests for the public subscription-plan list proxy route.
 *
 * Unlike every other proxy route in the app, this one is deliberately
 * unauthenticated (backs the public `/pricing` marketing page), so there is
 * no `@/auth`, `@/lib/admin-auth`, or `@/lib/backend-token` mocking here —
 * just a straight upstream-fetch passthrough.
 */
import { GET } from "./route";

describe("GET /api/subscription/plans", () => {
  let mockedFetch: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockedFetch = jest.fn().mockResolvedValue({
      status: 200,
      json: async () => [
        {
          id: "1",
          slug: "monthly",
          name: "Monthly",
          cadence: "MONTHLY",
          duration_days: 30,
          price_in_rupees: 499,
          active: true,
        },
      ],
    });
    global.fetch = mockedFetch as unknown as typeof fetch;
  });

  it("calls FastAPI's public plans endpoint with no Authorization header", async () => {
    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(mockedFetch).toHaveBeenCalledWith(
      expect.stringContaining("/subscription/plans"),
    );
    expect(body).toEqual([
      expect.objectContaining({ slug: "monthly", cadence: "MONTHLY" }),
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
