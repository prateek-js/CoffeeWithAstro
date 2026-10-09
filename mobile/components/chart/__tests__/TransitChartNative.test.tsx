import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";

import { fetchTransitSnapshot } from "@/lib/api";
import { parseTransitSnapshot, type RawTransitSnapshot } from "@/lib/transit-snapshot";
import type { ChartData, ChartPlanet } from "@/types/chart";

import { TransitChartNative } from "../TransitChartNative";

jest.mock("@/lib/api", () => ({ fetchTransitSnapshot: jest.fn() }));
const fetchMock = fetchTransitSnapshot as jest.Mock;

function natal(name: string, signIndex: number): ChartPlanet {
  return {
    planet_id: 0,
    name,
    longitude: signIndex * 30 + 10,
    sign_index: signIndex,
    sign_name: "x",
    degree_in_sign: 10,
    nakshatra_index: 0,
    nakshatra_name: "x",
    pada: 1,
    retrograde: false,
    speed: 1,
    house_number: 1,
  };
}

// Lagna Aries (0), Moon Leo (4): the two lenses anchor House 1 to different signs.
const CHART = {
  kundli_id: "k1",
  house_system: "P",
  planets: [
    natal("Ascendant", 0),
    natal("Sun", 4),
    natal("Moon", 4),
    natal("Mars", 1),
    natal("Mercury", 3),
    natal("Jupiter", 8),
    natal("Venus", 2),
    natal("Saturn", 10),
  ],
  house_cusps: { cusps: [], ascendant: 5, mc: 0, house_system: "P", fallback: false },
  divisional_charts: {},
  dashas: {
    dashas: [
      {
        lord: "Venus",
        start_date: "1990-01-01",
        end_date: "2100-01-01",
        antardashas: [{ lord: "Mercury", start_date: "1990-01-01", end_date: "2100-01-01" }],
      },
    ],
  },
  kp_cusps: [],
  kp_planet_sublords: [],
  kp_significators: {},
  chalit: [],
} as unknown as ChartData;

const renderChart = () => render(<TransitChartNative natalChart={CHART} kundliId="k1" />);
const time = () => screen.getByTestId("transit-sim-time").props.children as string;

describe("TransitChartNative", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockReturnValue(new Promise(() => {}));
  });

  it("shows the exact dual-lens labels, Moon selected by default", () => {
    renderChart();
    expect(screen.getByText("Outer Reality (Lagna)")).toBeTruthy();
    expect(screen.getByText("Inner Mindscape (Moon)")).toBeTruthy();
    expect(screen.getByTestId("transit-lens-moon").props.accessibilityState.selected).toBe(true);
    expect(screen.getByTestId("transit-lens-lagna").props.accessibilityState.selected).toBe(false);
  });

  it("anchors House 1 to the chosen lens' sign", () => {
    renderChart();
    expect(screen.getByTestId("transit-lens-hint").props.children).toContain("Leo");
    fireEvent.press(screen.getByTestId("transit-lens-lagna"));
    expect(screen.getByTestId("transit-lens-hint").props.children).toContain("Aries");
  });

  it("keeps simulated time, speed and range when the lens or chart style changes", () => {
    renderChart();
    fireEvent.press(screen.getByTestId("transit-plus-hour"));
    fireEvent.press(screen.getByTestId("transit-plus-hour"));
    fireEvent.press(screen.getByTestId("transit-speed-5"));
    fireEvent.press(screen.getByTestId("transit-range-60"));
    const before = time();

    fireEvent.press(screen.getByTestId("transit-lens-lagna"));
    fireEvent.press(screen.getByTestId("transit-style-south"));
    fireEvent.press(screen.getByTestId("transit-lens-moon"));
    fireEvent.press(screen.getByTestId("transit-style-circular"));

    expect(time()).toBe(before);
    expect(screen.getByTestId("transit-speed-5").props.accessibilityState.selected).toBe(true);
    expect(screen.getByTestId("transit-range-60").props.accessibilityState.selected).toBe(true);
  });

  it("switches between the three chart styles", () => {
    renderChart();
    expect(screen.getByTestId("transit-chart-north")).toBeTruthy();
    fireEvent.press(screen.getByTestId("transit-style-circular"));
    expect(screen.getByTestId("transit-chart-circular")).toBeTruthy();
    expect(screen.queryByTestId("transit-chart-north")).toBeNull();
    fireEvent.press(screen.getByTestId("transit-style-south"));
    expect(screen.getByTestId("transit-chart-south")).toBeTruthy();
  });

  it("labels the house inspector with its house from the natal Moon in the Lagna lens only (BUG-019)", () => {
    renderChart();
    expect(screen.getByText(/INSPECTOR$/)).toBeTruthy();
    expect(screen.queryByText(/FROM MOON$/)).toBeNull();

    fireEvent.press(screen.getByTestId("transit-lens-lagna"));
    expect(screen.getByText(/INSPECTOR · \d+ FROM MOON$/)).toBeTruthy();
  });

  it("moves time with the step controls", () => {
    renderChart();
    const before = time();
    fireEvent.press(screen.getByTestId("transit-plus-hour"));
    expect(time()).not.toBe(before);
  });

  it("toggles play/pause and stops requesting snapshots while playing", async () => {
    jest.useFakeTimers();
    try {
      renderChart();
      const before = time();
      fireEvent.press(screen.getByTestId("transit-play"));
      expect(screen.getByText("⏸ Pause")).toBeTruthy();
      await act(async () => {
        jest.advanceTimersByTime(3000);
      });
      expect(fetchMock).not.toHaveBeenCalled();
      expect(time()).not.toBe(before);
      fireEvent.press(screen.getByTestId("transit-play"));
      expect(screen.getByText("▶ Play")).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });

  it("renders a feed row per graha with BAV for the seven grahas only, and MD/AD tags", () => {
    renderChart();
    for (const key of ["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn"]) {
      expect(screen.getByTestId(`bav-${key}`)).toBeTruthy();
    }
    expect(screen.queryByTestId("bav-rahu")).toBeNull();
    expect(screen.queryByTestId("bav-ketu")).toBeNull();
    expect(screen.getByTestId("dasha-tag-venus").props.children).toBe("MD");
    expect(screen.getByTestId("dasha-tag-mercury").props.children).toBe("AD");
    expect(screen.queryByTestId("dasha-tag-sun")).toBeNull();
  });

  it("changes the per-graha house numbers with the lens", () => {
    renderChart();
    const row = () => within(screen.getByTestId("transit-feed-saturn"));
    expect(row().getByText(/^House \d+ from Moon$/)).toBeTruthy();
    expect(row().queryByText(/^House \d+ from Lagna$/)).toBeNull();
    fireEvent.press(screen.getByTestId("transit-lens-lagna"));
    expect(row().getByText(/^House \d+ from Lagna$/)).toBeTruthy();
    expect(row().queryByText(/^House \d+ from Moon$/)).toBeNull();
  });

  it("starts as approximate, then snaps to Swiss Ephemeris and overrides retrograde", async () => {
    jest.useFakeTimers();
    try {
      const at = new Date();
      const raw: RawTransitSnapshot = {
        timestamp: Math.floor(at.getTime() / 60000) * 60,
        baselines: { lagna_sign_id: 1, moon_sign_id: 5, lagna_degree: 0, moon_degree: 0 },
        dasha: { maha_lord: "venus", antar_lord: "mercury" },
        transits: {
          saturn: {
            current_sign_id: 11,
            house_from_lagna: 11,
            house_from_moon: 8,
            is_retrograde: true,
            longitude: 321.5,
            degree_in_sign: 21.5,
            bav_score: 4,
            vedha: { is_blocked: false, vedha_house: null, blocked_by: [] },
            dasha_role: null,
            interpretation: { lagna_favorable: true, moon_favorable: false, conflict: "bittersweet" },
          },
        },
      };
      fetchMock.mockResolvedValue(parseTransitSnapshot(raw));
      renderChart();
      expect(screen.getByTestId("ephemeris-source").props.children).toMatch(/^Approximate/);

      await act(async () => {
        jest.advanceTimersByTime(400);
      });
      await waitFor(() =>
        expect(screen.getByTestId("ephemeris-source").props.children).toBe("Swiss Ephemeris"),
      );
      expect(within(screen.getByTestId("transit-feed-saturn")).getByText(/Retrograde/)).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });

  it("fails soft when the snapshot request errors", async () => {
    jest.useFakeTimers();
    try {
      fetchMock.mockRejectedValue(new Error("down"));
      renderChart();
      await act(async () => {
        jest.advanceTimersByTime(400);
      });
      await waitFor(() =>
        expect(screen.getByTestId("ephemeris-source").props.children).toMatch(/unavailable/),
      );
      expect(screen.getByTestId("transit-feed")).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });
});
