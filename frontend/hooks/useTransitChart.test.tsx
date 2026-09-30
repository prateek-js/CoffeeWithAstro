/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { renderHook, waitFor } from "@testing-library/react";

import { useTransitChart } from "./useTransitChart";
import type { RawChartPlanet, RawChartData } from "@/types/chart";

// The hook decrypts the chart response via `decryptChartPayload` (AES-GCM
// over WebCrypto). Same stub as `useTransitAlerts.test.tsx`: tests exercise
// the fetch/decode wiring, not the wire encryption.
jest.mock("@/lib/chart-crypto", () => ({
  decryptChartPayload: jest.fn(async (buf: ArrayBuffer) =>
    JSON.parse(new TextDecoder().decode(new Uint8Array(buf))),
  ),
}));

function makePlanet(overrides: Partial<RawChartPlanet> = {}): RawChartPlanet {
  return {
    planet_id: 0,
    name: "Saturn",
    longitude: 45.5,
    sign_index: 1,
    sign_name: "Taurus",
    degree_in_sign: 15.5,
    nakshatra_index: 0,
    nakshatra_name: "Krittika",
    pada: 2,
    retrograde: false,
    speed: 0.1,
    ...overrides,
  };
}

function makeRawChart(
  transitPlanets: RawChartPlanet[] | null,
): RawChartData {
  return {
    kundli_id: "k-1",
    house_system: "P",
    planets: [
      makePlanet({ name: "Ascendant", planet_id: -1, sign_index: 0 }),
    ],
    house_cusps: {
      cusps: [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330],
      ascendant: 5,
      mc: 95,
      house_system: "P",
      fallback: false,
    },
    divisional_charts: {},
    dashas: { dashas: [] },
    kp_cusps: [],
    kp_planet_sublords: [],
    kp_significators: {},
    chalit: [{ planet: "Ascendant", natal_house: 1, chalit_house: 1 }],
    transit_planets: transitPlanets,
  };
}

function encryptedBody(raw: RawChartData): ArrayBuffer {
  return new TextEncoder().encode(JSON.stringify(raw)).buffer as ArrayBuffer;
}

describe("useTransitChart", () => {
  const FIXED_NOW = new Date(2026, 8, 30, 12, 0, 0); // 2026-09-30 local
  const RealDate = Date;
  const originalFetch = global.fetch;

  beforeEach(() => {
    // todayIsoDate() reads the wall clock — freeze it so the expected
    // transit_date query param is deterministic.
    jest.spyOn(global.Date, "now").mockImplementation(() => FIXED_NOW.getTime());
    const dateSpy = jest.spyOn(global, "Date");
    // Only `new Date()` (argless) is frozen; `new Date(x)` passes through.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (dateSpy as unknown as any).mockImplementation((arg?: unknown) =>
      arg === undefined ? new RealDate(FIXED_NOW) : new RealDate(arg as never),
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
    global.fetch = originalFetch;
  });

  it("fetches with house_system + today's transit_date and exposes decrypted chart", async () => {
    const transitPlanets = [makePlanet()];
    const fetchMock = jest.fn(async (url: unknown) => {
      expect(url).toBe("/api/chart/k-1?house_system=P&transit_date=2026-09-30");
      return {
        ok: true,
        status: 200,
        arrayBuffer: async () => encryptedBody(makeRawChart(transitPlanets)),
      } as unknown as Response;
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const { result } = renderHook(() => useTransitChart("k-1", "P"));

    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.error).toBeNull();
    expect(result.current.transitDate).toBe("2026-09-30");
    expect(result.current.chart?.transit_planets).toEqual(transitPlanets);
    // Natal data comes through the same response, house-attached.
    expect(result.current.chart?.planets[0].house_number).toBe(1);
  });

  it("re-fetches when the house system changes", async () => {
    const fetchMock = jest.fn(async (url: unknown) => ({
      ok: true,
      status: 200,
      arrayBuffer: async () => encryptedBody(makeRawChart([makePlanet()])),
    }) as unknown as Response);
    global.fetch = fetchMock as unknown as typeof fetch;

    const { result, rerender } = renderHook(
      ({ hs }: { hs: "P" | "W" }) => useTransitChart("k-1", hs),
      { initialProps: { hs: "P" as "P" | "W" } },
    );

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(fetchMock).toHaveBeenCalledTimes(1);

    rerender({ hs: "W" });
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(String(fetchMock.mock.calls[1]?.[0])).toContain("house_system=W");
  });

  it("surfaces a friendly error without throwing on 403", async () => {
    global.fetch = jest.fn(async () => ({
      ok: false,
      status: 403,
      json: async () => ({ error: "forbidden" }),
    }) as unknown as Response);

    const { result } = renderHook(() => useTransitChart("k-1", "P"));

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.chart).toBeNull();
    expect(result.current.error).toBe("You do not have access to this chart.");
  });

  it("surfaces a generic error on network failure", async () => {
    global.fetch = jest.fn(async () => {
      throw new Error("network down");
    });

    const { result } = renderHook(() => useTransitChart("k-1", "P"));

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.chart).toBeNull();
    expect(result.current.error).toBe(
      "Failed to load transit positions. Please try again.",
    );
  });
});
