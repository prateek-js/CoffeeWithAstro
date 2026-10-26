/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen, within } from "@testing-library/react";

import { NavataraReport } from "@/components/chart/NavataraReport";
import type { ChartData, ChartPlanet } from "@/types/chart";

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

// Saturn in Chitra (index 13 -> id 14 -> Tara 7); Moon in Ashlesha (index 8 -> Tara 2).
const transitChart = chartWith({
  transit_planets: [planet("Saturn", 13), planet("Moon", 8), planet("Jupiter", 8)],
});

const screenReport = () => within(screen.getByTestId("navatara-report"));

describe("NavataraReport", () => {
  it("shows when each warning and favorable window is in force", () => {
    render(<NavataraReport chart={chartWith({})} transitChart={transitChart} />);
    const report = screenReport();

    // Mars Mahadasha (Tara 7) warning: the Mahadasha span.
    const dashaWarning = report
      .getAllByTestId("navatara-warning")
      .find((w) => w.textContent?.includes("Dasha Alert"))!;
    expect(within(dashaWarning).getByTestId("navatara-window")).toHaveTextContent(
      "Mahadasha: Jan 1, 1990 – Jan 1, 2100",
    );
    expect(within(dashaWarning).getByTestId("navatara-window")).toHaveTextContent(/changes in [\d.]+ yrs/);

    // Saturn transit warning: a transit span with a countdown.
    const saturnWarning = report
      .getAllByTestId("navatara-warning")
      .find((w) => w.textContent?.includes("Transit Alert: Saturn"))!;
    expect(within(saturnWarning).getByTestId("navatara-window")).toHaveTextContent(/Transit: .+ – .+/);
    expect(within(saturnWarning).getByTestId("navatara-window")).toHaveTextContent(/leaves in/);

    // Mercury Antardasha (Tara 2) favorable window: the Antardasha span.
    const dashaHighlight = report
      .getAllByTestId("navatara-highlight")
      .find((h) => h.textContent?.includes("Mercury"))!;
    expect(within(dashaHighlight).getByTestId("navatara-window")).toHaveTextContent(
      "Antardasha: Jan 1, 1990 – Jan 1, 2100",
    );
  });

  it("shows the header, critical warnings, highlights and the matrix", () => {
    render(<NavataraReport chart={chartWith({})} transitChart={transitChart} kundliName="Asha" />);
    const report = screenReport();

    expect(report.getByTestId("navatara-natal-moon")).toHaveTextContent("Pushya");
    expect(report.getByTestId("navatara-dasha")).toHaveTextContent("Mars / Mercury");
    expect(report.getByTestId("navatara-transit-moon")).toHaveTextContent("Ashlesha (2nd Tara)");
    expect(report.getByTestId("navatara-energy-badge")).toHaveTextContent(
      "Sampat - 2nd Tara (Cycle 1): Favorable for Wealth & Prosperity",
    );
    expect(report.getByTestId("navatara-risk-level")).toHaveTextContent("Critical");

    const warnings = report.getAllByTestId("navatara-warning");
    expect(warnings.length).toBeGreaterThanOrEqual(2); // Mars Dasha + Saturn transit
    warnings.forEach((w) => expect(w).toHaveAttribute("data-category", "Naidhana"));
    expect(report.getByText(/Saturn is active in your 7th Tara \(Naidhana\)/)).toBeInTheDocument();

    expect(report.getAllByTestId("navatara-highlight").length).toBeGreaterThan(0);
    expect(within(report.getByTestId("navatara-recommendations")).getByText("Hold off")).toBeInTheDocument();
  });

  it("renders the 9-row matrix with active chips", () => {
    render(<NavataraReport chart={chartWith({})} transitChart={transitChart} />);
    const report = screenReport();

    expect(within(report.getByTestId("navatara-matrix")).getAllByRole("row")).toHaveLength(10); // header + 9
    const row1 = within(report.getByTestId("navatara-row-1"));
    expect(row1.getByText("Pushya")).toBeInTheDocument();
    expect(row1.getByText("Anuradha")).toBeInTheDocument();
    expect(row1.getByText("Uttara Bhadrapada")).toBeInTheDocument();

    const naidhanaCell1 = screen.getAllByTestId("navatara-cell-7-1")[0];
    expect(naidhanaCell1).toHaveAttribute("data-active", "true");
    expect(naidhanaCell1).toHaveTextContent("Chitra");
    expect(naidhanaCell1).toHaveTextContent("MD: Mars");
    expect(naidhanaCell1).toHaveTextContent("♄ Saturn");
    expect(screen.getAllByTestId("navatara-cell-1-1")[0]).toHaveAttribute("data-active", "false");
  });

  it("degrades to the base table when dasha and transits are missing", () => {
    render(
      <NavataraReport
        chart={chartWith({ dashas: { dashas: [] } })}
        transitChart={null}
        transitError="Failed to load transit chart."
      />,
    );
    const report = screenReport();

    expect(report.getByTestId("navatara-dasha")).toHaveTextContent("Unavailable");
    expect(report.getByTestId("navatara-transit-moon")).toHaveTextContent("Unavailable");
    expect(report.getByTestId("navatara-energy")).toHaveTextContent("Unavailable");
    expect(report.getByTestId("navatara-notes")).toHaveTextContent("Dasha data is unavailable");
    expect(report.getByTestId("navatara-notes")).toHaveTextContent("Live transit data is unavailable");
    expect(report.queryByTestId("navatara-warnings")).not.toBeInTheDocument();
    expect(report.queryByTestId("navatara-no-warnings")).not.toBeInTheDocument();
    expect(report.getAllByRole("row")).toHaveLength(10);
  });

  it("shows a loading note while transits load", () => {
    render(<NavataraReport chart={chartWith({})} transitChart={null} transitLoading />);
    const report = screenReport();
    expect(report.getByTestId("navatara-transit-moon")).toHaveTextContent("Loading…");
    expect(report.getByTestId("navatara-notes")).toHaveTextContent("Loading today's transits…");
  });

  it("says so when the Moon-less transit snapshot is simply absent", () => {
    render(<NavataraReport chart={chartWith({})} transitChart={null} />);
    expect(screenReport().getByTestId("navatara-notes")).toHaveTextContent("Live transit data is unavailable");
  });

  it("confirms when no Tara 3/5/7 activation exists", () => {
    // Dasha Mercury/Mercury (Tara 2), Jupiter transit only.
    const chart = chartWith({
      dashas: { dashas: [{ lord: "Mercury", start_date: "1990-01-01", end_date: "2100-01-01" }] },
    });
    render(<NavataraReport chart={chart} transitChart={chartWith({ transit_planets: [planet("Jupiter", 8)] })} />);
    const report = screenReport();
    expect(report.getByTestId("navatara-no-warnings")).toBeInTheDocument();
    expect(report.getByTestId("navatara-risk-level")).toHaveTextContent("Clear");
    expect(within(report.getByTestId("navatara-recommendations")).getByText("No inauspicious Tara is active.")).toBeInTheDocument();
  });

  it("explains when there is nothing to recommend", () => {
    render(<NavataraReport chart={chartWith({ dashas: { dashas: [] } })} transitChart={null} />);
    const recs = within(screenReport().getByTestId("navatara-recommendations"));
    expect(recs.getByText(/No benefic Tara is active/)).toBeInTheDocument();
    expect(recs.getByText("Nothing to hold off on based on the data available.")).toBeInTheDocument();
  });

  it("renders a Janma caution card", () => {
    // Moon transiting Pushya itself = Tara 1.
    render(
      <NavataraReport
        chart={chartWith({ dashas: { dashas: [] } })}
        transitChart={chartWith({ transit_planets: [planet("Moon", 7)] })}
      />,
    );
    const report = screenReport();
    expect(report.getByTestId("navatara-caution")).toHaveTextContent("The transiting Moon is in your 1st Tara (Janma)");
    expect(report.getByTestId("navatara-risk-level")).toHaveTextContent("Caution");
    expect(report.getByTestId("navatara-energy-badge")).toHaveTextContent("Janma - 1st Tara (Cycle 1): Go gently");
  });

  it("shows a message when the chart has no natal Moon", () => {
    render(<NavataraReport chart={chartWith({ planets: [planet("Sun", 0)] })} transitChart={null} />);
    expect(screen.getByTestId("navatara-unavailable")).toBeInTheDocument();
    expect(screen.queryByTestId("navatara-export-pdf")).not.toBeInTheDocument();
  });

  describe("PDF export", () => {
    const originalPrint = window.print;
    afterEach(() => {
      window.print = originalPrint;
      document.body.classList.remove("printing-navatara");
    });

    it("mounts a printable copy under <body> with the report title and date", () => {
      render(<NavataraReport chart={chartWith({})} transitChart={transitChart} kundliName="Asha" />);
      const print = screen.getByTestId("navatara-print");
      expect(print.parentElement).toBe(document.body);
      expect(print).toHaveClass("print-dossier", "navatara-print-root");
      expect(print).toHaveTextContent("Navatara Chakra");
      expect(print).toHaveTextContent("Asha · Generated");
      expect(within(print).getByTestId("navatara-matrix")).toBeInTheDocument();
    });

    it("flags the body for printing, opens the dialog, and cleans up after print", () => {
      window.print = jest.fn(() => {
        expect(document.body).toHaveClass("printing-navatara");
      });
      render(<NavataraReport chart={chartWith({})} transitChart={transitChart} />);

      fireEvent.click(screen.getByTestId("navatara-export-pdf"));
      expect(window.print).toHaveBeenCalledTimes(1);
      expect(document.body).toHaveClass("printing-navatara");

      window.dispatchEvent(new Event("afterprint"));
      expect(document.body).not.toHaveClass("printing-navatara");
    });
  });

  it("renders both Dasha and Transit Nakshatra timings with date ranges and change dates", () => {
    render(<NavataraReport chart={chartWith({})} transitChart={transitChart} />);
    const report = screenReport();

    // Dasha timing in header
    const dashaStat = report.getByTestId("navatara-dasha");
    expect(dashaStat).toHaveTextContent("MD: 1990–2100");
    expect(dashaStat).toHaveTextContent("AD:");

    // Transit Moon timing in header
    const transitMoonStat = report.getByTestId("navatara-transit-moon");
    expect(transitMoonStat).toHaveTextContent("until");

    // Dedicated Nakshatra timings section
    const timingsSection = report.getByTestId("navatara-nakshatra-timings");
    expect(timingsSection).toBeInTheDocument();
    expect(timingsSection).toHaveTextContent("Vimshottari Dasha Nakshatra Periods");
    expect(timingsSection).toHaveTextContent("Planetary Transit (Gochar) Nakshatra Timings");
    expect(timingsSection).toHaveTextContent("Saturn in Chitra");
  });
});
