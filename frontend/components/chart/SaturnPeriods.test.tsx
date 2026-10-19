/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";

import type { SaturnPeriods as Data, SaturnPhase } from "@/types/chart";
import { SaturnPeriods } from "./SaturnPeriods";

const remedy = { brew_method: "Slow French press", bean_origin: "Coorg", mineral_note: "Pink salt" };

function phase(key: string, n: number, sign: string, start: string, end: string): SaturnPhase {
  return {
    phase_key: key,
    phase: `Phase ${key}`,
    phase_number: n,
    house_from_moon: 1,
    severity: n === 2 ? 3 : 2,
    saturn_sign: sign,
    start_date: start,
    end_date: end,
    narrative: `Narrative ${key}`,
    remedy,
  };
}

const DATA: Data = {
  moon_sign: "Virgo",
  sade_sati: [
    {
      cycle_number: 1,
      start_date: "2006-11-02",
      end_date: "2014-11-03",
      phases: [
        phase("sade_sati_rising", 1, "Leo", "2006-11-02", "2009-09-10"),
        phase("sade_sati_peak", 2, "Virgo", "2009-09-10", "2011-11-16"),
        phase("sade_sati_setting", 3, "Libra", "2011-11-16", "2014-11-03"),
      ],
    },
  ],
  dhaiya: [
    {
      ...phase("dhaiya_8th", 1, "Taurus", "2017-01-27", "2020-01-25"),
      severity: 1,
      segments: [
        ["2017-01-27", "2017-06-21"],
        ["2017-10-27", "2020-01-25"],
      ],
    },
  ],
};

describe("SaturnPeriods", () => {
  it("shows the active Sade Sati phase, progress and remedy", () => {
    render(<SaturnPeriods periods={DATA} today="2010-06-01" />);
    expect(screen.getByTestId("saturn-hero")).toHaveAttribute("data-status", "sade_sati");
    expect(screen.getByText("You are in Sade Sati")).toBeInTheDocument();
    expect(screen.getByTestId("saturn-phase-label")).toHaveTextContent("Phase sade_sati_peak");
    expect(screen.getByTestId("saturn-cycle-progress")).toBeInTheDocument();
    expect(screen.getByTestId("saturn-remedy")).toHaveTextContent("Coorg");
    expect(screen.getByTestId("saturn-next")).toHaveTextContent("Jan 27, 2017");
  });

  it("marks past, active and upcoming rows", () => {
    render(<SaturnPeriods periods={DATA} today="2010-06-01" />);
    const row = (key: string, start: string) =>
      screen.getByTestId(`saturn-phase-${key}-${start}`);
    expect(row("sade_sati_rising", "2006-11-02")).toHaveTextContent("Past");
    expect(row("sade_sati_peak", "2009-09-10")).toHaveTextContent("Active");
    expect(row("sade_sati_setting", "2011-11-16")).toHaveTextContent("Upcoming");
  });

  it("shows an active Dhaiya without the cycle progress bar", () => {
    render(<SaturnPeriods periods={DATA} today="2018-03-01" />);
    expect(screen.getByTestId("saturn-hero")).toHaveAttribute("data-status", "dhaiya");
    expect(screen.getByText("Ashtama Shani (8th from Moon)", { selector: "h3" })).toBeInTheDocument();
    expect(screen.queryByTestId("saturn-cycle-progress")).not.toBeInTheDocument();
  });

  it("explains a Dhaiya split by a retrograde dip", () => {
    render(<SaturnPeriods periods={DATA} today="2018-03-01" />);
    expect(screen.getByTestId("saturn-dhaiya-2017-01-27")).toHaveTextContent(
      /briefly leaves and re-enters/,
    );
  });

  it("shows the clear state with no remedy between windows", () => {
    render(<SaturnPeriods periods={DATA} today="2025-01-01" />);
    expect(screen.getByTestId("saturn-hero")).toHaveAttribute("data-status", "neutral");
    expect(screen.queryByTestId("saturn-remedy")).not.toBeInTheDocument();
  });

  it("falls back when the chart predates saturn_periods", () => {
    render(<SaturnPeriods periods={null} />);
    expect(screen.getByTestId("saturn-unavailable")).toBeInTheDocument();
  });
});
