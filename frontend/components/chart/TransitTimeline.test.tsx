/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

import { TransitTimeline } from "./TransitTimeline";
import type { ChartData, RawChartPlanet, RawChartData } from "@/types/chart";

// The timeline decrypts per-date chart responses via `decryptChartPayload`
// (AES-GCM over WebCrypto). Tests exercise the gate/scrub logic, not the
// wire encryption, so decryption is stubbed to a plain UTF-8 JSON decode.
jest.mock("@/lib/chart-crypto", () => ({
  decryptChartPayload: jest.fn(async (buf: ArrayBuffer) =>
    JSON.parse(new TextDecoder().decode(new Uint8Array(buf))),
  ),
}));

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

function makeTransitPlanet(overrides: Partial<RawChartPlanet> = {}): RawChartPlanet {
  return {
    planet_id: 6,
    name: "Saturn",
    longitude: 45.5,
    sign_index: 1,
    sign_name: "Taurus",
    degree_in_sign: 15.5,
    nakshatra_index: 3,
    nakshatra_name: "Rohini",
    pada: 2,
    retrograde: false,
    speed: 0.1,
    ...overrides,
  };
}

const mockNatalChart: ChartData = {
  kundli_id: "k-1",
  house_system: "P",
  planets: [
    {
      planet_id: -1,
      name: "Ascendant",
      longitude: 40,
      sign_index: 1,
      sign_name: "Taurus",
      degree_in_sign: 10,
      nakshatra_index: 3,
      nakshatra_name: "Rohini",
      pada: 2,
      retrograde: false,
      speed: 0,
      house_number: 1,
    },
  ],
  house_cusps: {
    cusps: [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330],
    ascendant: 40,
    mc: 130,
    house_system: "P",
    fallback: false,
  },
  divisional_charts: {},
  dashas: { dashas: [] },
  kp_cusps: [],
  kp_planet_sublords: [],
  kp_significators: {},
  chalit: [{ planet: "Ascendant", natal_house: 1, chalit_house: 1 }],
};

function encryptedBody(raw: RawChartData): ArrayBuffer {
  return new TextEncoder().encode(JSON.stringify(raw)).buffer as ArrayBuffer;
}

function makeTransitChartResponse(transitPlanets: RawChartPlanet[]): RawChartData {
  return {
    kundli_id: "k-1",
    house_system: "P",
    planets: mockNatalChart.planets,
    house_cusps: mockNatalChart.house_cusps,
    divisional_charts: {},
    dashas: { dashas: [] },
    kp_cusps: [],
    kp_planet_sublords: [],
    kp_significators: {},
    chalit: mockNatalChart.chalit,
    transit_planets: transitPlanets,
  };
}

describe("TransitTimeline", () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it("shows the locked gate with pricing + premium upsell for a non-premium user without a grant", async () => {
    global.fetch = jest.fn(async (url: string) => {
      if (url.includes("/api/transit-timeline/access/")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            hasAccess: false,
            expiresAt: null,
            priceInRupees: 299,
            durationDays: 180,
            isPremium: false,
          }),
        } as unknown as Response;
      }
      throw new Error(`unexpected fetch: ${url}`);
    }) as unknown as typeof fetch;

    render(<TransitTimeline kundliId="k-1" chart={mockNatalChart} />);

    const gate = await screen.findByTestId("transit-timeline-locked-gate");
    expect(gate).toBeInTheDocument();
    expect(screen.getByTestId("transit-timeline-unlock-button")).toHaveTextContent(
      "Unlock (₹299)",
    );
    expect(screen.getByTestId("transit-timeline-premium-upsell-link")).toBeInTheDocument();
  });

  it("shows the timeline viewer for a premium user and fetches today's transit chart", async () => {
    const fetchMock = jest.fn(async (url: string) => {
      if (url.includes("/api/transit-timeline/access/")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            hasAccess: true,
            expiresAt: null,
            priceInRupees: 299,
            durationDays: 180,
            isPremium: true,
          }),
        } as unknown as Response;
      }
      if (url.includes("transit_date=")) {
        return {
          ok: true,
          status: 200,
          arrayBuffer: async () =>
            encryptedBody(makeTransitChartResponse([makeTransitPlanet()])),
        } as unknown as Response;
      }
      throw new Error(`unexpected fetch: ${url}`);
    }) as unknown as jest.Mock;
    global.fetch = fetchMock as unknown as typeof fetch;

    render(<TransitTimeline kundliId="k-1" chart={mockNatalChart} />);

    const viewer = await screen.findByTestId("transit-timeline-viewer");
    expect(viewer).toBeInTheDocument();
    // Per-date positions fetched through the shared chart proxy.
    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(([u]) => String(u).includes("transit_date=")),
      ).toBe(true);
    });
    expect(screen.getByTestId("transit-planet-Saturn")).toHaveTextContent("House 1");
  });

  it("steps to the next date via the scrubber and fetches that date", async () => {
    const fetchMock = jest.fn(async (url: string) => {
      if (url.includes("/api/transit-timeline/access/")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            hasAccess: true,
            expiresAt: null,
            priceInRupees: 299,
            durationDays: 180,
            isPremium: true,
          }),
        } as unknown as Response;
      }
      if (url.includes("transit_date=")) {
        return {
          ok: true,
          status: 200,
          arrayBuffer: async () =>
            encryptedBody(makeTransitChartResponse([makeTransitPlanet()])),
        } as unknown as Response;
      }
      throw new Error(`unexpected fetch: ${url}`);
    }) as unknown as jest.Mock;
    global.fetch = fetchMock as unknown as typeof fetch;

    render(<TransitTimeline kundliId="k-1" chart={mockNatalChart} />);

    await screen.findByTestId("transit-timeline-viewer");
    await screen.findByTestId("transit-planet-Saturn");
    const callsAfterMount = fetchMock.mock.calls.length;

    fireEvent.click(screen.getByTestId("transit-timeline-next"));

    await waitFor(() => {
      expect(fetchMock.mock.calls.length).toBeGreaterThan(callsAfterMount);
    });
    const latestTransitCall = [...fetchMock.mock.calls]
      .map(([u]) => String(u))
      .reverse()
      .find((u) => u.includes("transit_date="));
    // Range fetches carry the same proxy shape the static Transit tab uses.
    expect(latestTransitCall).toContain("/api/chart/k-1");
  });

  it("shows the upsell gate when the access check returns 404/403", async () => {
    global.fetch = jest.fn(async (url: string) => {
      if (url.includes("/api/transit-timeline/access/")) {
        return {
          ok: false,
          status: 403,
          json: async () => ({ error: "forbidden" }),
        } as unknown as Response;
      }
      throw new Error(`unexpected fetch: ${url}`);
    }) as unknown as typeof fetch;

    render(<TransitTimeline kundliId="k-1" chart={mockNatalChart} />);

    const errorCard = await screen.findByText(/forbidden/);
    expect(errorCard).toBeInTheDocument();
    expect(
      screen.queryByTestId("transit-timeline-viewer"),
    ).not.toBeInTheDocument();
  });
});
