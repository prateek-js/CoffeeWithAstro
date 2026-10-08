import { ApiError, fetchTransitSnapshot, setUnauthorizedHandler } from "../api";
import { decryptChartPayload } from "../chart-crypto";
import type { RawTransitSnapshot } from "../transit-snapshot";

jest.mock("../chart-crypto", () => ({ decryptChartPayload: jest.fn() }));

const decrypt = decryptChartPayload as jest.Mock;

const RAW: RawTransitSnapshot = {
  timestamp: 1711972800,
  baselines: { lagna_sign_id: 8, moon_sign_id: 1, lagna_degree: 12.5, moon_degree: 3.25 },
  dasha: { maha_lord: "venus", antar_lord: "mercury" },
  transits: {},
};

describe("fetchTransitSnapshot", () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
    jest.clearAllMocks();
    setUnauthorizedHandler(null);
  });

  it("calls the FastAPI snapshot route with the bearer token and decodes to 0-based camelCase", async () => {
    const buf = new ArrayBuffer(4);
    const fetchMock = jest.fn().mockResolvedValue({ ok: true, arrayBuffer: async () => buf });
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    decrypt.mockResolvedValue(RAW);

    const snapshot = await fetchTransitSnapshot("tok", "k1", 1711972800, "W");

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain("/transit-snapshot/k1?timestamp=1711972800&house_system=W");
    expect(init.headers).toEqual({ Authorization: "Bearer tok" });
    expect(decrypt).toHaveBeenCalledWith(buf, "k1");
    expect(snapshot.baselines.lagnaSignIndex).toBe(7);
    expect(snapshot.dasha).toEqual({ maha: "venus", antar: "mercury" });
  });

  it("forwards the abort signal", async () => {
    const fetchMock = jest.fn().mockResolvedValue({ ok: true, arrayBuffer: async () => new ArrayBuffer(0) });
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    decrypt.mockResolvedValue(RAW);
    const controller = new AbortController();

    await fetchTransitSnapshot("tok", "k1", 1, "P", controller.signal);

    expect(fetchMock.mock.calls[0][1].signal).toBe(controller.signal);
  });

  it("throws ApiError and fires the unauthorized handler on 401", async () => {
    globalThis.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({ detail: "expired" }),
    }) as unknown as typeof fetch;
    const onUnauthorized = jest.fn();
    setUnauthorizedHandler(onUnauthorized);

    await expect(fetchTransitSnapshot("tok", "k1", 1)).rejects.toBeInstanceOf(ApiError);
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });
});
