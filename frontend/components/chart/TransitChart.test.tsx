/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen, within } from "@testing-library/react";

import { TransitChart } from "@/components/chart/TransitChart";
import { calculateMoonIngressSchedule } from "@/lib/moon-transit-engine";
import { getConflictText, getTransitInterpretation } from "@/lib/transit-interpretation";
import { bavScore, extractNatalBaselines } from "@/lib/transit-lenses";
import type { TransitSnapshot } from "@/lib/transit-snapshot";
import type { ChartData, ChartPlanet } from "@/types/chart";

// Deterministic sky: every graha sits in a fixed sign regardless of the clock.
// Natal: Aries Moon, Scorpio Lagna. Saturn in Aquarius (sign 10) is the 11th
// from the Moon with Jupiter (Leo, sign 4) in its 5th: Vedha-blocked. From the
// Lagna that same Saturn is in the 4th (testing) while it is favorable from the
// Moon, so the lenses disagree ("resilience").
const SKY_SIGNS: Record<string, number> = {
  Sun: 2,
  Moon: 2,
  Mars: 2,
  Mercury: 2,
  Jupiter: 4,
  Venus: 2,
  Saturn: 10,
  Rahu: 2,
  Ketu: 8,
};

jest.mock("@/lib/moon-transit-engine", () => {
  const actual = jest.requireActual("@/lib/moon-transit-engine");
  const symbols: Record<string, string> = {
    Sun: "☉",
    Moon: "☽",
    Mars: "♂",
    Mercury: "☿",
    Jupiter: "♃",
    Venus: "♀",
    Saturn: "♄",
    Rahu: "☊",
    Ketu: "☋",
  };
  return {
    ...actual,
    calculateTransitingPlanets: (_date: Date, referenceSignIndex = 0) => {
      const planets = Object.keys(symbols).map((name) =>
        actual.buildPlanetPosition(
          name,
          symbols[name],
          SKY_SIGNS[name] * 30 + 10,
          1,
          false,
          referenceSignIndex,
        ),
      );
      const moonBase = planets.find((p: { name: string }) => p.name === "Moon");
      return {
        planets,
        moon: {
          ...moonBase,
          illuminationPct: 50,
          phaseName: "Full Moon",
          tithiNumber: 15,
          tithiName: "Purnima",
          paksha: "Shukla",
          currentHouseFromLagna: moonBase.houseNumber,
          currentHouseFromMoon: moonBase.houseNumber,
          isChandrashtama: false,
          isArdhAshtama: false,
          gocharQuality: "neutral",
          gocharEffect: "",
          ingressTime: new Date(0),
          egressTime: new Date(0),
          hoursInCurrentSign: 54,
          remainingHoursInSign: 20,
        },
      };
    },
    calculateMoonIngressSchedule: jest.fn(() => []),
  };
});

let mockSnapshot: { snapshot: TransitSnapshot | null; status: "idle" | "loading" | "ready" | "error" };
jest.mock("@/hooks/useTransitSnapshot", () => ({
  useTransitSnapshot: () => mockSnapshot,
}));

function natalPlanet(name: string, signIndex: number): ChartPlanet {
  return {
    planet_id: 0,
    name,
    longitude: signIndex * 30 + 10,
    sign_index: signIndex,
    sign_name: "",
    degree_in_sign: 10,
    nakshatra_index: 0,
    nakshatra_name: "",
    pada: 1,
    retrograde: false,
    speed: 1,
    house_number: 1,
  };
}

const CHART: ChartData = {
  kundli_id: "k-1",
  house_system: "P",
  planets: [
    natalPlanet("Ascendant", 7),
    natalPlanet("Sun", 4),
    natalPlanet("Moon", 0),
    natalPlanet("Mars", 9),
    natalPlanet("Mercury", 5),
    natalPlanet("Jupiter", 8),
    natalPlanet("Venus", 3),
    natalPlanet("Saturn", 10),
  ],
  house_cusps: { cusps: [], ascendant: 215, mc: 0, house_system: "P", fallback: false },
  divisional_charts: {},
  dashas: {
    dashas: [
      {
        lord: "Saturn",
        start_date: "2000-01-01",
        end_date: "2100-01-01",
        antardashas: [{ lord: "Mercury", start_date: "2000-01-01", end_date: "2100-01-01" }],
      },
    ],
  },
  kp_cusps: [],
  kp_planet_sublords: [],
  kp_significators: {},
  chalit: [],
};

const LAGNA = "Outer Reality (Lagna)";
const MOON = "Inner Mindscape (Moon)";

function renderChart() {
  return render(<TransitChart natalChart={CHART} kundliId="k-1" />);
}

describe("TransitChart dual lens", () => {
  beforeEach(() => {
    mockSnapshot = { snapshot: null, status: "idle" };
  });

  it("offers exactly the two lens labels, defaulting to the Moon", () => {
    renderChart();
    const group = screen.getByRole("radiogroup", { name: "Dual lens" });
    const options = within(group).getAllByRole("radio");
    expect(options.map((o) => o.textContent)).toEqual([LAGNA, MOON]);
    expect(screen.getByRole("radio", { name: MOON })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("radio", { name: LAGNA })).toHaveAttribute("aria-checked", "false");
  });

  it("anchors House 1 to the natal Moon sign, then to the Lagna sign when toggled (North)", () => {
    renderChart();
    fireEvent.click(screen.getByRole("button", { name: "North Indian" }));

    // Moon lens: House 1 = Aries (sign 1).
    expect(within(screen.getByTestId("transit-north-house-1")).getByText("♈ 1")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("radio", { name: LAGNA }));
    // Lagna lens: House 1 = Scorpio (sign 8).
    expect(within(screen.getByTestId("transit-north-house-1")).getByText("♏ 8")).toBeInTheDocument();
  });

  it("anchors House 1 the same way on the South Indian chart", () => {
    renderChart();
    fireEvent.click(screen.getByRole("button", { name: "South Indian" }));

    // South Indian signs are fixed; the cell holding House 1 moves with the lens.
    expect(within(screen.getByTestId("transit-south-house-1")).getByText(/Ari/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: LAGNA }));
    expect(within(screen.getByTestId("transit-south-house-1")).getByText(/Sco/)).toBeInTheDocument();
  });

  it("keeps the simulated moment when the lens or the chart style changes", () => {
    renderChart();
    fireEvent.click(screen.getByRole("button", { name: "+1h" }));
    fireEvent.click(screen.getByRole("button", { name: "+1h" }));
    const before = screen.getByTestId("simulated-moment").textContent;

    fireEvent.click(screen.getByRole("radio", { name: LAGNA }));
    expect(screen.getByTestId("simulated-moment").textContent).toBe(before);

    fireEvent.click(screen.getByRole("button", { name: "South Indian" }));
    expect(screen.getByTestId("simulated-moment").textContent).toBe(before);

    fireEvent.click(screen.getByRole("radio", { name: MOON }));
    expect(screen.getByTestId("simulated-moment").textContent).toBe(before);
  });

  it("keeps the play state, speed and date range when the lens changes", () => {
    const { unmount } = renderChart();
    fireEvent.change(screen.getByLabelText("Simulation speed"), { target: { value: "5" } });
    fireEvent.click(screen.getByRole("button", { name: "60 Days" }));
    fireEvent.click(screen.getByRole("button", { name: "▶ Play Motion" }));
    expect(screen.getByRole("button", { name: "⏸ Pause" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("radio", { name: LAGNA }));

    expect(screen.getByRole("button", { name: "⏸ Pause" })).toBeInTheDocument();
    expect(screen.getByLabelText("Simulation speed")).toHaveValue("5");
    expect(screen.getByRole("button", { name: "60 Days" })).toHaveClass("bg-primary/20");

    fireEvent.click(screen.getByRole("button", { name: "⏸ Pause" }));
    unmount();
  });
});

describe("TransitChart analytics", () => {
  beforeEach(() => {
    mockSnapshot = { snapshot: null, status: "idle" };
  });

  it("shows the Ashtakavarga score for Sun..Saturn and none for the nodes", () => {
    renderChart();
    const natalSigns = extractNatalBaselines(CHART).natalSigns!;
    expect(screen.getByTestId("bav-saturn")).toHaveTextContent(
      `BAV ${bavScore(natalSigns, "saturn", 10)}/8`,
    );
    expect(screen.getByTestId("bav-sun")).toHaveTextContent(
      `BAV ${bavScore(natalSigns, "sun", 2)}/8`,
    );
    expect(screen.queryByTestId("bav-rahu")).not.toBeInTheDocument();
    expect(screen.queryByTestId("bav-ketu")).not.toBeInTheDocument();
  });

  it("flags the Vedha-blocked planet with text, naming the obstructing planet", () => {
    renderChart();
    expect(screen.getByTestId("vedha-saturn")).toHaveTextContent("Vedha: blocked by Jupiter");
    expect(screen.queryByTestId("vedha-jupiter")).not.toBeInTheDocument();
  });

  it("tags and glows exactly the running Maha and Antar Dasha lords", () => {
    renderChart();
    expect(screen.getByTestId("dasha-tag-saturn")).toHaveTextContent("MD");
    expect(screen.getByTestId("dasha-tag-mercury")).toHaveTextContent("AD");
    expect(screen.queryByTestId("dasha-tag-venus")).not.toBeInTheDocument();
    expect(screen.getByTestId("transit-feed-saturn")).toHaveAttribute("data-dasha-role", "maha");
    expect(screen.getByTestId("transit-dasha-lords")).toHaveTextContent("MD · Saturn");
    expect(screen.getByTestId("transit-dasha-lords")).toHaveTextContent("AD · Mercury");

    // The glow also appears on all three charts shown together.
    expect(screen.getAllByTestId("dasha-glow-saturn")).toHaveLength(3);
    expect(screen.queryByTestId("dasha-glow-venus")).not.toBeInTheDocument();
  });

  it("marks planets on all three charts with an accessible description", () => {
    renderChart();
    const marks = screen.getAllByTestId("chart-mark-saturn");
    expect(marks).toHaveLength(3);
    for (const mark of marks) {
      expect(mark).toHaveTextContent(/Saturn.*Vedha-blocked.*Maha Dasha lord/);
    }
  });

  it("switches the interpretation text and house with the lens, and names the lens conflict", () => {
    renderChart();
    const saturn = screen.getByTestId("transit-feed-saturn");

    // Moon lens: 11th from Moon, favorable.
    expect(saturn).toHaveTextContent("House 11 from Moon");
    expect(saturn).toHaveTextContent(getTransitInterpretation("saturn", 11, "moon"));
    expect(screen.getByTestId("conflict-saturn")).toHaveTextContent(getConflictText("resilience"));

    fireEvent.click(screen.getByRole("radio", { name: LAGNA }));
    const saturnLagna = screen.getByTestId("transit-feed-saturn");
    // Lagna lens: 4th from Scorpio Lagna.
    expect(saturnLagna).toHaveTextContent("House 4 from Lagna");
    expect(saturnLagna).toHaveTextContent(getTransitInterpretation("saturn", 4, "lagna"));
    expect(saturnLagna).toHaveTextContent("H11 from Moon");
    // The conflict is a property of the pair of lenses, so it stays.
    expect(screen.getByTestId("conflict-saturn")).toHaveAttribute("data-conflict", "resilience");
  });

  it("updates the analytics live as the simulated time moves", () => {
    renderChart();
    const before = screen.getByTestId("simulated-moment").textContent;
    fireEvent.click(screen.getByRole("button", { name: "+1h" }));
    expect(screen.getByTestId("simulated-moment").textContent).not.toBe(before);
    expect(screen.getByTestId("transit-feed-saturn")).toBeInTheDocument();
  });
});

describe("TransitChart ephemeris source", () => {
  it("reports an approximate source until a snapshot arrives", () => {
    mockSnapshot = { snapshot: null, status: "loading" };
    renderChart();
    expect(screen.getByTestId("ephemeris-source")).toHaveTextContent("Approximate");
  });

  it("says so when the snapshot request failed, and still renders client values", () => {
    mockSnapshot = { snapshot: null, status: "error" };
    renderChart();
    expect(screen.getByTestId("ephemeris-source")).toHaveTextContent("ephemeris unavailable");
    expect(screen.getByTestId("transit-feed-saturn")).toBeInTheDocument();
  });

  it("snaps positions and retrograde to the snapshot and labels it Swiss Ephemeris", () => {
    // Move Jupiter from Leo (sign 4) to Virgo (sign 5) and mark it retrograde:
    // it leaves Saturn's Vedha house, so Saturn is no longer blocked.
    mockSnapshot = {
      status: "ready",
      snapshot: {
        timestamp: 0,
        baselines: { lagnaSignIndex: 7, moonSignIndex: 0, lagnaDegree: 0, moonDegree: 0 },
        dasha: { maha: "saturn", antar: "mercury" },
        transits: {
          jupiter: {
            signIndex: 5,
            longitude: 5 * 30 + 12,
            degreeInSign: 12,
            isRetrograde: true,
            houseFromLagna: 11,
            houseFromMoon: 6,
            bavScore: null,
            vedha: { isBlocked: false, vedhaHouse: null, blockedBy: [] },
            dashaRole: null,
          },
        },
      },
    };
    renderChart();

    expect(screen.getByTestId("ephemeris-source")).toHaveTextContent("Swiss Ephemeris");
    expect(screen.getByTestId("transit-feed-jupiter")).toHaveTextContent("Retrograde");
    expect(screen.getByTestId("transit-feed-jupiter")).toHaveTextContent("Virgo");
    expect(screen.queryByTestId("vedha-saturn")).not.toBeInTheDocument();
  });
});

// BUG-019: Chandrashtama is the Moon in the 8th from the NATAL MOON, never the
// 8th from Lagna. In the default fixture the sky Moon (Gemini) is the 8th from
// the Scorpio Lagna but only the 3rd from the Aries natal Moon.
function chartWith(lagnaSign: number, moonSign: number): ChartData {
  return {
    ...CHART,
    planets: CHART.planets.map((p) =>
      p.name === "Ascendant"
        ? natalPlanet("Ascendant", lagnaSign)
        : p.name === "Moon"
          ? natalPlanet("Moon", moonSign)
          : p,
    ),
  };
}

describe("TransitChart Chandrashtama is counted from the natal Moon (BUG-019)", () => {
  beforeEach(() => {
    mockSnapshot = { snapshot: null, status: "idle" };
    (calculateMoonIngressSchedule as jest.Mock).mockClear();
  });

  it("Lagna lens: house 8 is not labelled Chandrashtama when the Moon is not 8th from the natal Moon", () => {
    renderChart();
    fireEvent.click(screen.getByRole("button", { name: "North Indian" }));
    fireEvent.click(screen.getByRole("radio", { name: LAGNA }));

    expect(screen.getByTestId("transit-north-house-8")).not.toHaveTextContent("⚠️");
    expect(screen.queryByText(/Chandrashtama/)).not.toBeInTheDocument();
    expect(screen.queryByText("8th house")).not.toBeInTheDocument();
    expect(screen.getByText(/Shubha Transit/)).toBeInTheDocument();
    // The interpretation panel applies the Moon-gochar rule for the house from the
    // natal Moon (3rd), not the 8th-from-Lagna rule.
    expect(screen.getByText(/House 8 from Ascendant · 3 from Natal Moon/)).toBeInTheDocument();
  });

  it("Moon lens is unchanged: house 8 stays marked as the Chandrashtama house", () => {
    renderChart();
    fireEvent.click(screen.getByRole("button", { name: "North Indian" }));

    expect(screen.getByTestId("transit-north-house-8")).toHaveTextContent("⚠️");
    expect(screen.getByText("Chandrashtama")).toBeInTheDocument();
  });

  it("Lagna lens, Moon really in Chandrashtama: marks the Moon's own Lagna house, not house 8", () => {
    // natal Moon Scorpio (7) -> Gemini (2) is its 8th; Lagna Pisces (11) -> Gemini is house 4.
    render(<TransitChart natalChart={chartWith(11, 7)} kundliId="k-1" />);
    fireEvent.click(screen.getByRole("button", { name: "North Indian" }));
    fireEvent.click(screen.getByRole("radio", { name: LAGNA }));

    expect(screen.getByTestId("transit-north-house-4")).toHaveTextContent("⚠️");
    expect(screen.getByTestId("transit-north-house-8")).not.toHaveTextContent("⚠️");
    expect(screen.getAllByText(/Chandrashtama/).length).toBeGreaterThan(0);
  });

  it("anchors the ingress schedule to the natal Moon in both lenses", () => {
    renderChart();
    const lastReference = () => {
      const calls = (calculateMoonIngressSchedule as jest.Mock).mock.calls;
      return calls[calls.length - 1][2];
    };
    expect(lastReference()).toBe(0);

    fireEvent.click(screen.getByRole("radio", { name: LAGNA }));
    expect(lastReference()).toBe(0);
  });
});
