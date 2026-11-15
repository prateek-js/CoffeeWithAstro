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
      ok: true,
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
      { cache: "no-store" },
    );
    expect(body).toEqual([
      expect.objectContaining({ id: "pack-500", credits: 500 }),
    ]);
  });

  it("falls back to default packs when FastAPI is unreachable", async () => {
    mockedFetch.mockRejectedValue(new Error("network error"));

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(Array.isArray(body)).toBe(true);
    expect(body.length).toBeGreaterThan(0);
  });

  it("falls back to default packs when upstream returns non-OK status", async () => {
    mockedFetch.mockResolvedValue({
      ok: false,
      status: 503,
      json: async () => ({ error: "service_unavailable" }),
    });

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(Array.isArray(body)).toBe(true);
    expect(body.length).toBeGreaterThan(0);
  });
});
