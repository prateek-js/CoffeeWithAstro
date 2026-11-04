/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen, within } from "@testing-library/react";

import { ChartTabs } from "@/components/chart/ChartTabs";
import { JAIMINI_FIXTURE, fixturePlanet } from "@/components/chart/jaimini/jaimini.fixture";
import { ASTROLOGY_SYSTEM_STORAGE_KEY } from "@/hooks/useAstrologySystem";
import type { ChartData } from "@/types/chart";

const baseChart: ChartData = {
  kundli_id: "k-1",
  house_system: "P",
  planets: [
    fixturePlanet("Sun", 1, "Taurus", 25.5, { chara_karaka: "Atmakaraka" }),
    fixturePlanet("Moon", 4, "Leo", 18.25, { house_number: 4, chara_karaka: "Amatyakaraka" }),
    fixturePlanet("Mars", 9, "Capricorn", 7.75, { house_number: 9 }),
    fixturePlanet("Ascendant", 1, "Taurus", 10),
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
  chalit: [],
  jaimini: JAIMINI_FIXTURE,
};

let mockChartData: ChartData = baseChart;

jest.mock("@/hooks/useChart", () => ({
  useChart: () => ({
    chart: mockChartData,
    loading: false,
    error: null,
    houseSystem: "P",
    setHouseSystem: jest.fn(),
  }),
}));

jest.mock("@/hooks/useTransitChart", () => ({
  useTransitChart: () => ({ chart: null, loading: false, error: null, transitDate: "2026-09-30" }),
}));

jest.mock("@/components/chart/TransitChart", () => ({ TransitChart: () => null }));
jest.mock("@/components/chart/ThreeDChartViewer", () => ({ ThreeDChartViewer: () => null }));

let mockFeatureAccess: Record<string, string> = {};

jest.mock("@/components/feature-flags/FeatureFlagsProvider", () => ({
  useFeature: () => ({ access: "available", mode: null }),
  useFeatureAccess: () =>
    new Proxy({}, { get: (_target, key: string) => mockFeatureAccess[key] ?? "available" }),
}));

// Views live in a dropdown: open it, then pick the view.
function openMenu() {
  if (!screen.queryByRole("menu")) fireEvent.click(screen.getByTestId("chart-view-menu"));
}

function pickView(view: string) {
  openMenu();
  fireEvent.click(screen.getByTestId(`chart-tab-${view}`));
}

function openJaimini() {
  render(<ChartTabs kundliId="k-1" />);
  fireEvent.click(screen.getByTestId("astrology-system-jaimini"));
}

describe("ChartTabs astrology system switch", () => {
  beforeEach(() => {
    mockChartData = baseChart;
    window.localStorage.setItem(ASTROLOGY_SYSTEM_STORAGE_KEY, "parashari");
  });

  it("starts in Parashari with its tabs and the house-system selector", () => {
    render(<ChartTabs kundliId="k-1" />);

    expect(screen.getByTestId("astrology-system-parashari")).toHaveAttribute("aria-selected", "true");
    openMenu();
    expect(screen.getByTestId("chart-tab-north")).toBeInTheDocument();
    expect(screen.getByTestId("chart-tab-kp")).toBeInTheDocument();
    expect(screen.getByTestId("house-system-select")).toBeInTheDocument();
    expect(screen.queryByTestId("chart-tab-jaiminiKarakas")).not.toBeInTheDocument();
  });

  it("switches to the four Jaimini tabs and drops the house-system selector", () => {
    openJaimini();

    expect(screen.getByTestId("astrology-system-jaimini")).toHaveAttribute("aria-selected", "true");
    openMenu();
    expect(screen.getByTestId("chart-tab-jaiminiChart")).toHaveAttribute("aria-checked", "true");
    expect(screen.getByTestId("chart-tab-jaiminiKarakas")).toBeInTheDocument();
    expect(screen.getByTestId("chart-tab-jaiminiPadas")).toBeInTheDocument();
    expect(screen.queryByTestId("chart-tab-jaiminiDrishti")).not.toBeInTheDocument();
    expect(screen.getByTestId("chart-tab-jaiminiDasha")).toBeInTheDocument();
    expect(screen.getByTestId("chart-tab-jaiminiReading")).toBeInTheDocument();
    expect(screen.queryByTestId("chart-tab-north")).not.toBeInTheDocument();
    expect(screen.queryByTestId("chart-tab-kp")).not.toBeInTheDocument();
    // Four short views need no section headings.
    expect(screen.queryByTestId("chart-section-charts")).not.toBeInTheDocument();
    expect(screen.queryByTestId("chart-section-jaimini")).not.toBeInTheDocument();
    expect(screen.queryByTestId("house-system-select")).not.toBeInTheDocument();
    expect(screen.getByTestId("jaimini-house-note")).toHaveTextContent("Whole Sign");
  });

  it("shows the twelve arudha padas in the Padas tab", () => {
    // Taurus Lagna; every graha one sign further than the Lagna's own, so lord placements are easy to follow.
    mockChartData = {
      ...baseChart,
      planets: [
        fixturePlanet("Sun", 1, "Taurus", 5),
        fixturePlanet("Moon", 4, "Leo", 5),
        fixturePlanet("Mars", 9, "Capricorn", 5),
        fixturePlanet("Mercury", 2, "Gemini", 5),
        fixturePlanet("Jupiter", 7, "Scorpio", 5),
        fixturePlanet("Venus", 3, "Cancer", 5),
        fixturePlanet("Saturn", 10, "Aquarius", 5),
        fixturePlanet("Rahu", 5, "Virgo", 5),
        fixturePlanet("Ketu", 11, "Pisces", 5),
        fixturePlanet("Ascendant", 1, "Taurus", 10),
      ],
    };
    openJaimini();
    pickView("jaiminiPadas");

    const table = screen.getByTestId("arudha-padas");
    expect(within(table).getAllByTestId(/^arudha-row-A/)).toHaveLength(12);
    // Taurus Lagna: Venus rules the 1st and sits in Cancer (house 3). 3 houses to the lord, 3 more = house 5.
    const al = screen.getByTestId("arudha-row-A1");
    expect(al).toHaveTextContent("A1 (AL)");
    expect(al).toHaveTextContent("Venus");
    expect(screen.getByTestId("arudha-lands-A1")).toHaveTextContent("House 5");
    expect(screen.getByTestId("arudha-row-A12")).toHaveTextContent("A12 (UL)");
  });

  it("remembers the choice for the next visit", () => {
    openJaimini();
    expect(window.localStorage.getItem(ASTROLOGY_SYSTEM_STORAGE_KEY)).toBe("jaimini");

    render(<ChartTabs kundliId="k-1" />);
    const switches = screen.getAllByTestId("astrology-system-jaimini");
    expect(switches[switches.length - 1]).toHaveAttribute("aria-selected", "true");
  });

  it("returns to the first Parashari view when switching back from a Jaimini tab", () => {
    openJaimini();
    pickView("jaiminiDasha");
    fireEvent.click(screen.getByTestId("astrology-system-parashari"));

    expect(screen.getByTestId("chart-view-current")).toHaveTextContent("North Indian");
    expect(screen.getByTestId("house-system-select")).toBeInTheDocument();
  });

  it("explains when the chart has no Jaimini data (older cached payload)", () => {
    mockChartData = { ...baseChart, jaimini: undefined };
    openJaimini();

    expect(screen.getByTestId("jaimini-unavailable")).toBeInTheDocument();
    expect(screen.queryByTestId("jaimini-summary")).not.toBeInTheDocument();
  });
});

describe("Jaimini views", () => {
  beforeEach(() => {
    mockChartData = baseChart;
    window.localStorage.setItem(ASTROLOGY_SYSTEM_STORAGE_KEY, "parashari");
  });

  it("Chart tab: marks the Lagna and Karakamsa and summarises the Atmakaraka", () => {
    openJaimini();

    expect(screen.getByTestId("jaimini-chart")).toBeInTheDocument();
    expect(screen.getByTestId("jaimini-lagna-marker")).toBeInTheDocument();
    expect(screen.getByTestId("jaimini-karakamsa-marker")).toHaveTextContent("KM");
    expect(screen.getByTestId("jaimini-atmakaraka")).toHaveTextContent("Sun");
    expect(screen.getByTestId("jaimini-atmakaraka")).toHaveTextContent("Taurus");
    expect(screen.getByTestId("jaimini-karakamsa")).toHaveTextContent("Pisces");
  });

  it("Chart tab: uses the North Indian layout with the Lagna sign in the top cell", () => {
    openJaimini();
    const chart = screen.getByTestId("jaimini-chart");

    // The North Indian kendra diamond is present (the South Indian grid has none).
    expect(chart.querySelector('polygon[points="150,0 300,150 150,300 0,150"]')).not.toBeNull();
    expect(chart.getAttribute("viewBox")).toBe("0 0 300 300");

    // Lagna is Taurus (sign index 1): house 1 shows sign number 2, then 3, 4... anti-clockwise.
    const taurus = screen.getByTestId("jaimini-sign-1");
    expect(within(taurus).getByTestId("jaimini-lagna-marker")).toBeInTheDocument();
    expect(within(taurus).getByText("2")).toBeInTheDocument();
    expect(within(screen.getByTestId("jaimini-sign-2")).getByText("3")).toBeInTheDocument();
    expect(within(screen.getByTestId("jaimini-sign-0")).getByText("1")).toBeInTheDocument();
  });

  it("Chart tab: Karakamsa Lagna rotates the chart so the Karakamsa sign is the top cell", () => {
    openJaimini();
    expect(screen.getByTestId("jaimini-origin-lagna")).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByTestId("jaimini-origin-note")).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("jaimini-origin-karakamsa"));

    expect(screen.getByTestId("jaimini-origin-karakamsa")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("jaimini-origin-note")).toHaveTextContent("Cast from Pisces");

    // Pisces (sign index 11) is house 1; the real Lagna (Taurus) is tagged where it falls.
    const chart = screen.getByTestId("jaimini-chart");
    const houses = Array.from(chart.querySelectorAll('[data-testid^="jaimini-sign-"]'));
    expect(houses[0]).toBe(screen.getByTestId("jaimini-sign-11"));
    expect(within(screen.getByTestId("jaimini-sign-11")).getByTestId("jaimini-origin-karakamsa-marker")).toHaveTextContent("KL");
    expect(within(screen.getByTestId("jaimini-sign-1")).getByTestId("jaimini-lagna-marker")).toHaveTextContent("Asc");
    expect(screen.queryByTestId("jaimini-karakamsa-marker")).not.toBeInTheDocument();

    // Planets stay in their signs: the Sun is still in Taurus.
    expect(within(screen.getByTestId("jaimini-sign-1")).getByTestId("planet-Sun")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("jaimini-origin-lagna"));
    expect(screen.getAllByTestId("jaimini-lagna-marker")).toHaveLength(1);
    expect(within(screen.getByTestId("jaimini-sign-1")).getByTestId("jaimini-lagna-marker")).toHaveTextContent("Lagna");
  });

  it("Chart tab: hides the Karakamsa Lagna toggle when the chart has no Karakamsa", () => {
    mockChartData = { ...baseChart, jaimini: { ...JAIMINI_FIXTURE, karakamsa: null } };
    openJaimini();

    expect(screen.queryByTestId("jaimini-origin-karakamsa")).not.toBeInTheDocument();
    expect(screen.getByTestId("jaimini-lagna-marker")).toBeInTheDocument();
  });

  it("Chart tab: shows every karaka's role badge on its planet", () => {
    openJaimini();
    const chart = screen.getByTestId("jaimini-chart");

    expect(within(chart).getByTestId("planet-Sun")).toHaveTextContent("AK");
    expect(within(chart).getByTestId("planet-Moon")).toHaveTextContent("AmK");
    expect(within(chart).getByTestId("planet-Mars")).toHaveTextContent("BK");
  });

  it("Karakas tab: lists each karaka with its placement and aspected bodies", () => {
    openJaimini();
    pickView("jaiminiKarakas");

    const bk = screen.getByTestId("karaka-row-BK");
    expect(bk).toHaveTextContent("Bhratrikaraka");
    expect(bk).toHaveTextContent("Mars");
    expect(bk).toHaveTextContent("Capricorn");
    expect(bk).toHaveTextContent("7.75°");
    // The Ascendant is shown as Lagna.
    expect(bk).toHaveTextContent("Lagna");
    expect(bk).toHaveTextContent("Moon");
    expect(screen.getByTestId("karaka-row-AK")).toHaveTextContent("Self, soul and overall destiny");
  });

  it("Chart tab: rashi drishti starts on the Atmakaraka's sign and highlights the signs it aspects", () => {
    openJaimini();

    expect(screen.getByTestId("rashi-drishti-heading")).toHaveTextContent("Sun in Taurus");
    for (const sign of [3, 6, 9]) {
      expect(screen.getByTestId(`jaimini-sign-${sign}-aspected`)).toBeInTheDocument();
    }
    expect(screen.queryByTestId("jaimini-sign-0-aspected")).not.toBeInTheDocument();
    // Capricorn is aspected and holds Mars (the BK).
    expect(screen.getByTestId("drishti-target-9")).toHaveTextContent("Mars · BK");
  });

  it("Chart tab: picking a planet moves the aspects and lists the Lagna it hits", () => {
    openJaimini();
    fireEvent.click(screen.getByTestId("drishti-planet-Mars"));

    expect(screen.getByTestId("rashi-drishti-heading")).toHaveTextContent("Mars in Capricorn");
    for (const sign of [1, 4, 7]) {
      expect(screen.getByTestId(`jaimini-sign-${sign}-aspected`)).toBeInTheDocument();
    }
    expect(screen.queryByTestId("jaimini-sign-3-aspected")).not.toBeInTheDocument();
    // Taurus holds the Lagna and the Sun (AK).
    const taurus = screen.getByTestId("drishti-target-1");
    expect(taurus).toHaveTextContent("Lagna");
    expect(taurus).toHaveTextContent("Sun · AK");
    expect(screen.getByTestId("drishti-target-7")).toHaveTextContent("Empty");
  });

  it("Chart tab: clicking a sign on the chart selects that sign", () => {
    openJaimini();
    fireEvent.click(screen.getByTestId("jaimini-sign-4"));

    expect(screen.getByTestId("rashi-drishti-heading")).toHaveTextContent("Leo");
    expect(screen.getByTestId("rashi-drishti-heading")).not.toHaveTextContent("Moon");
    for (const sign of [0, 6, 9]) {
      expect(screen.getByTestId(`jaimini-sign-${sign}-aspected`)).toBeInTheDocument();
    }
  });

  it("Chart tab: rashi drishti works in the Karakamsa Lagna orientation too", () => {
    openJaimini();
    fireEvent.click(screen.getByTestId("jaimini-origin-karakamsa"));

    // Aspects are by sign: the Atmakaraka's (Sun in Taurus) targets are unchanged...
    expect(screen.getByTestId("rashi-drishti-heading")).toHaveTextContent("Sun in Taurus");
    for (const sign of [3, 6, 9]) {
      expect(screen.getByTestId(`jaimini-sign-${sign}-aspected`)).toBeInTheDocument();
    }
    expect(screen.getByTestId("drishti-target-9")).toHaveTextContent("Mars · BK");

    // ...and picking a planet or clicking a cell still moves the highlight.
    fireEvent.click(screen.getByTestId("drishti-planet-Mars"));
    for (const sign of [1, 4, 7]) {
      expect(screen.getByTestId(`jaimini-sign-${sign}-aspected`)).toBeInTheDocument();
    }
    fireEvent.click(screen.getByTestId("jaimini-sign-4"));
    expect(screen.getByTestId("rashi-drishti-heading")).toHaveTextContent("Leo");
    for (const sign of [0, 6, 9]) {
      expect(screen.getByTestId(`jaimini-sign-${sign}-aspected`)).toBeInTheDocument();
    }

    // The selection survives switching back to the Lagna chart.
    fireEvent.click(screen.getByTestId("jaimini-origin-lagna"));
    expect(screen.getByTestId("rashi-drishti-heading")).toHaveTextContent("Leo");
    expect(screen.getByTestId("jaimini-sign-0-aspected")).toBeInTheDocument();
  });

  it("Chara Dasha tab: shows sign periods and drills into antardashas", () => {
    openJaimini();
    pickView("jaiminiDasha");

    expect(screen.getByTestId("chara-dasha-view")).toHaveTextContent("Chara Dasha");
    expect(screen.getByTestId("chara-dasha-view")).toHaveTextContent("in reverse");
    const taurus = screen.getByTestId("mahadasha-row-Taurus");
    expect(taurus).toHaveTextContent("Jan 1, 1990");
    expect(taurus).toHaveTextContent("Jan 1, 1998");
    expect(taurus).toHaveTextContent("♉");

    fireEvent.click(taurus);
    expect(screen.getByTestId("chara-dasha-view")).toHaveTextContent("Antardashas of Taurus");
    expect(screen.getByTestId("antardasha-row-Taurus-Aries")).toBeInTheDocument();
  });

  it("does not show the Parashari planet table in Jaimini", () => {
    render(<ChartTabs kundliId="k-1" />);
    fireEvent.click(screen.getByTestId("planets-toggle"));
    expect(screen.getByTestId("planet-compact-card")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("astrology-system-jaimini"));
    expect(screen.queryByTestId("planet-compact-card")).not.toBeInTheDocument();
    expect(screen.queryByTestId("planets-toggle")).not.toBeInTheDocument();
  });
});

describe("Jaimini AI reading", () => {
  const READING = {
    sections: [
      {
        key: "AK",
        title: "Soul & Purpose (Atmakaraka - AK)",
        body: "First paragraph.\n\nSecond paragraph.",
      },
      { key: "DK", title: "Partnership & Spouse (Darakaraka - DK)", body: "Spouse text." },
    ],
    degraded: false,
    current_dasha: { sign: "Sagittarius", start_date: "2024-06-25", end_date: "2034-06-25" },
    free_questions_remaining: 9,
    token_balance: 3,
  };
  const originalFetch = global.fetch;
  let fetchMock: jest.Mock;

  function respond(status: number, body: unknown) {
    fetchMock.mockResolvedValue({ ok: status >= 200 && status < 300, status, json: async () => body });
  }

  function openReading() {
    openJaimini();
    pickView("jaiminiReading");
  }

  beforeEach(() => {
    mockChartData = baseChart;
    mockFeatureAccess = {};
    window.localStorage.setItem(ASTROLOGY_SYSTEM_STORAGE_KEY, "parashari");
    fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;
    respond(200, READING);
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("waits for the user before spending an AI question", () => {
    openReading();

    expect(screen.getByTestId("jaimini-reading-empty")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("generates the reading for this kundli and shows each karaka section", async () => {
    openReading();
    fireEvent.click(screen.getByTestId("jaimini-reading-generate"));

    const result = await screen.findByTestId("jaimini-reading-result");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/jaimini/reading");
    expect(JSON.parse(init.body)).toEqual({ kundli_id: "k-1" });

    expect(within(result).getByText("Chara Dasha: Sagittarius")).toBeInTheDocument();
    expect(result).toHaveTextContent("2024-06-25 – 2034-06-25");
    const ak = screen.getByTestId("jaimini-reading-AK");
    expect(ak).toHaveTextContent("Soul & Purpose (Atmakaraka - AK)");
    expect(within(ak).getByText("First paragraph.")).toBeInTheDocument();
    expect(within(ak).getByText("Second paragraph.")).toBeInTheDocument();
    expect(screen.getByTestId("jaimini-reading-DK")).toHaveTextContent("Spouse text.");
    expect(screen.getByTestId("quota-counter")).toHaveTextContent("9");
    expect(screen.getByTestId("jaimini-reading-generate")).toHaveTextContent("Regenerate reading");
  });

  it("keeps a generated reading when switching tabs, without spending another question", async () => {
    openReading();
    fireEvent.click(screen.getByTestId("jaimini-reading-generate"));
    await screen.findByTestId("jaimini-reading-result");

    pickView("jaiminiChart");
    pickView("jaiminiReading");

    expect(screen.getByTestId("jaimini-reading-result")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("offers to buy tokens on a 402 instead of showing an error", async () => {
    respond(402, { detail: { error: "quota_exhausted" } });
    openReading();
    fireEvent.click(screen.getByTestId("jaimini-reading-generate"));

    expect(await screen.findByTestId("insufficient-tokens")).toBeInTheDocument();
    expect(screen.queryByTestId("jaimini-reading-error")).not.toBeInTheDocument();
    expect(screen.queryByTestId("jaimini-reading-result")).not.toBeInTheDocument();
  });

  it("says so when the AI provider is unavailable, rather than presenting a reading", async () => {
    respond(200, {
      ...READING,
      degraded: true,
      sections: [{ key: "unavailable", title: "Reading unavailable", body: "Try again later." }],
    });
    openReading();
    fireEvent.click(screen.getByTestId("jaimini-reading-generate"));

    expect(await screen.findByTestId("jaimini-reading-degraded")).toHaveTextContent("nothing was charged");
    expect(screen.queryByTestId("jaimini-reading-result")).not.toBeInTheDocument();
    // The refunded call's pre-refund balance is not shown as if it were current.
    expect(screen.queryByTestId("quota-counter")).not.toBeInTheDocument();
  });

  it("explains a chart that lacks Jaimini data (422)", async () => {
    respond(422, { detail: "Jaimini data is not available for this chart" });
    openReading();
    fireEvent.click(screen.getByTestId("jaimini-reading-generate"));

    expect(await screen.findByTestId("jaimini-reading-error")).toHaveTextContent(
      "Jaimini data is not available for this chart",
    );
  });

  it("removes the Reading tab when the feature is hidden", () => {
    mockFeatureAccess = { jaimini_reading: "hidden" };
    openJaimini();

    openMenu();
    expect(screen.queryByTestId("chart-tab-jaiminiReading")).not.toBeInTheDocument();
    expect(screen.getByTestId("chart-tab-jaiminiChart")).toBeInTheDocument();
  });

  it("keeps a locked Reading tab but never offers to generate", () => {
    mockFeatureAccess = { jaimini_reading: "locked" };
    openJaimini();

    openMenu();
    expect(screen.getByTestId("chart-tab-jaiminiReading")).toHaveTextContent("🔒");
    pickView("jaiminiReading");
    expect(screen.queryByTestId("jaimini-reading-generate")).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
