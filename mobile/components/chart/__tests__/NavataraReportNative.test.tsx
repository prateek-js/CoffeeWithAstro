/**
 * NavataraReportNative: layout of the engine's output, graceful degradation,
 * and the PDF export flow (expo-print -> expo-sharing).
 */
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";

import * as Print from "expo-print";
import * as Sharing from "expo-sharing";

import { NavataraReportNative } from "../NavataraReportNative";
import type { ChartData, ChartPlanet } from "@/types/chart";

jest.mock("expo-print", () => ({ printToFileAsync: jest.fn() }));
jest.mock("expo-sharing", () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));

/** Substring match: RNTL's toHaveTextContent is exact for plain strings. */
const has = (text: string) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));

const printToFileAsync = Print.printToFileAsync as jest.Mock;
const isAvailableAsync = Sharing.isAvailableAsync as jest.Mock;
const shareAsync = Sharing.shareAsync as jest.Mock;

function planet(name: string, nakshatraIndex: number): ChartPlanet {
  return {
    planet_id: 0,
    name,
    longitude: 0,
    sign_index: 0,
    sign_name: "Aries",
    degree_in_sign: 0,
    nakshatra_index: nakshatraIndex,
    nakshatra_name: "x",
    pada: 1,
    retrograde: false,
    speed: 1,
    house_number: 1,
  };
}

function chartWith(overrides: Partial<ChartData>): ChartData {
  return {
    kundli_id: "k1",
    house_system: "P",
    planets: [planet("Moon", 7)], // Pushya
    house_cusps: { cusps: [], ascendant: 0, mc: 0, house_system: "P", fallback: false },
    divisional_charts: {},
    dashas: {
      dashas: [
        {
          lord: "Mars",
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
    ...overrides,
  };
}

// Saturn in Chitra (Tara 7); Moon and Jupiter in Ashlesha (Tara 2).
const transitChart = chartWith({
  transit_planets: [planet("Saturn", 13), planet("Moon", 8), planet("Jupiter", 8)],
});

beforeEach(() => {
  jest.clearAllMocks();
  printToFileAsync.mockResolvedValue({ uri: "file:///tmp/navatara.pdf" });
  isAvailableAsync.mockResolvedValue(true);
  shareAsync.mockResolvedValue(undefined);
});

describe("NavataraReportNative", () => {
  it("shows header, critical warnings, highlights and recommendations", () => {
    render(<NavataraReportNative chart={chartWith({})} transitChart={transitChart} kundliName="Asha" />);

    expect(screen.getByTestId("navatara-natal-moon")).toHaveTextContent(has("Pushya (Saturn)"));
    expect(screen.getByTestId("navatara-dasha")).toHaveTextContent(has("Mars / Mercury"));
    expect(screen.getByTestId("navatara-transit-moon")).toHaveTextContent(has("Ashlesha (2nd Tara)"));
    expect(screen.getByTestId("navatara-energy-badge")).toHaveTextContent(has("Sampat - 2nd Tara (Cycle 1): Favorable for Wealth & Prosperity"));
    expect(screen.getByTestId("navatara-risk-level")).toHaveTextContent(has("Overall: Critical"));

    expect(screen.getAllByTestId("navatara-warning").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("Transit Alert: Saturn is active in your 7th Tara (Naidhana)")).toBeTruthy();
    expect(screen.getAllByTestId("navatara-highlight").length).toBeGreaterThan(0);
    expect(within(screen.getByTestId("navatara-recommendations")).getByText("Hold off")).toBeTruthy();
  });

  it("renders a card per Tara with cycle rows and active chips", () => {
    render(<NavataraReportNative chart={chartWith({})} transitChart={transitChart} />);

    for (let tara = 1; tara <= 9; tara++) {
      expect(screen.getByTestId(`navatara-row-${tara}`)).toBeTruthy();
    }
    const row1 = within(screen.getByTestId("navatara-row-1"));
    expect(row1.getByText("1. Janma")).toBeTruthy();
    expect(row1.getByText(/Uttara Bhadrapada/)).toBeTruthy();

    const cell = within(screen.getByTestId("navatara-cell-7-1"));
    expect(cell.getByText(/Chitra/)).toBeTruthy();
    expect(cell.getByText("MD: Mars")).toBeTruthy();
    expect(cell.getByText("♄ Saturn")).toBeTruthy();
    expect(cell.getAllByTestId("navatara-chip")).toHaveLength(2);
    expect(within(screen.getByTestId("navatara-cell-1-1")).queryAllByTestId("navatara-chip")).toHaveLength(0);
  });

  it("degrades to the base table when Dasha and transits are missing", () => {
    render(
      <NavataraReportNative
        chart={chartWith({ dashas: { dashas: [] } })}
        transitChart={null}
        transitError="Failed to load transit positions."
      />,
    );

    expect(screen.getByTestId("navatara-dasha")).toHaveTextContent(has("Unavailable"));
    expect(screen.getByTestId("navatara-transit-moon")).toHaveTextContent(has("Unavailable"));
    expect(screen.getByTestId("navatara-energy")).toHaveTextContent(has("Unavailable"));
    expect(screen.getByTestId("navatara-notes")).toHaveTextContent(has("Dasha data is unavailable"));
    expect(screen.getByTestId("navatara-notes")).toHaveTextContent(has("Live transit data is unavailable"));
    expect(screen.queryByTestId("navatara-warnings")).toBeNull();
    expect(screen.queryByTestId("navatara-no-warnings")).toBeNull();
    expect(screen.getByText("Nothing to hold off on based on the data available.")).toBeTruthy();
    expect(screen.getByTestId("navatara-row-9")).toBeTruthy();
  });

  it("shows a loading note while transits load", () => {
    render(<NavataraReportNative chart={chartWith({})} transitChart={null} transitLoading />);
    expect(screen.getByTestId("navatara-transit-moon")).toHaveTextContent(has("Loading…"));
    expect(screen.getByTestId("navatara-notes")).toHaveTextContent(has("Loading today's transits…"));
  });

  it("confirms when no Tara 3/5/7 activation exists", () => {
    const chart = chartWith({
      dashas: { dashas: [{ lord: "Mercury", start_date: "1990-01-01", end_date: "2100-01-01" }] },
    });
    render(<NavataraReportNative chart={chart} transitChart={chartWith({ transit_planets: [planet("Jupiter", 8)] })} />);
    expect(screen.getByTestId("navatara-no-warnings")).toBeTruthy();
    expect(screen.getByTestId("navatara-risk-level")).toHaveTextContent(has("Overall: Clear"));
    expect(screen.getByText("No inauspicious Tara is active.")).toBeTruthy();
  });

  it("renders a Janma caution card", () => {
    render(
      <NavataraReportNative
        chart={chartWith({ dashas: { dashas: [] } })}
        transitChart={chartWith({ transit_planets: [planet("Moon", 7)] })}
      />,
    );
    expect(screen.getByTestId("navatara-caution")).toHaveTextContent(has("The transiting Moon is in your 1st Tara (Janma)"));
    expect(screen.getByTestId("navatara-risk-level")).toHaveTextContent(has("Overall: Caution"));
  });

  it("explains when there is no benefic Tara to recommend", () => {
    render(<NavataraReportNative chart={chartWith({ dashas: { dashas: [] } })} transitChart={null} />);
    expect(screen.getByText(/No benefic Tara is active/)).toBeTruthy();
  });

  it("shows a message when the chart has no natal Moon", () => {
    render(<NavataraReportNative chart={chartWith({ planets: [planet("Sun", 0)] })} transitChart={null} />);
    expect(screen.getByTestId("navatara-unavailable")).toBeTruthy();
    expect(screen.queryByTestId("navatara-export-pdf")).toBeNull();
  });

  describe("PDF export", () => {
    it("renders the report to a PDF and opens the share sheet", async () => {
      render(<NavataraReportNative chart={chartWith({})} transitChart={transitChart} kundliName="Asha" />);
      fireEvent.press(screen.getByTestId("navatara-export-pdf"));

      await waitFor(() => expect(shareAsync).toHaveBeenCalledTimes(1));
      const { html } = printToFileAsync.mock.calls[0][0];
      expect(html).toContain("Navatara Chakra");
      expect(html).toContain("Asha");
      expect(html).toContain("Pushya (Saturn)");
      expect(shareAsync).toHaveBeenCalledWith(
        "file:///tmp/navatara.pdf",
        expect.objectContaining({ mimeType: "application/pdf" }),
      );
      expect(screen.queryByTestId("navatara-export-error")).toBeNull();
    });

    it("explains when sharing is unavailable", async () => {
      isAvailableAsync.mockResolvedValue(false);
      render(<NavataraReportNative chart={chartWith({})} transitChart={transitChart} />);
      fireEvent.press(screen.getByTestId("navatara-export-pdf"));

      await waitFor(() =>
        expect(screen.getByTestId("navatara-export-error")).toHaveTextContent(has("Sharing isn't available on this device.")),
      );
      expect(shareAsync).not.toHaveBeenCalled();
    });

    it("shows an error when PDF creation fails, and can retry", async () => {
      printToFileAsync.mockRejectedValueOnce(new Error("boom"));
      render(<NavataraReportNative chart={chartWith({})} transitChart={transitChart} />);
      fireEvent.press(screen.getByTestId("navatara-export-pdf"));

      await waitFor(() =>
        expect(screen.getByTestId("navatara-export-error")).toHaveTextContent(has("Could not create the PDF")),
      );

      fireEvent.press(screen.getByTestId("navatara-export-pdf"));
      await waitFor(() => expect(shareAsync).toHaveBeenCalledTimes(1));
      expect(screen.queryByTestId("navatara-export-error")).toBeNull();
    });
  });
});
