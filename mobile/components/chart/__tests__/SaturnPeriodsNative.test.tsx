import { render, within } from "@testing-library/react-native";

import type { SaturnPeriods, SaturnPhase } from "@/types/chart";

import { SaturnPeriodsNative } from "../SaturnPeriodsNative";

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

const DATA: SaturnPeriods = {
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

const renderWith = (periods: SaturnPeriods | null, today?: string) =>
  render(
    <SaturnPeriodsNative periods={periods} today={today} />,
  );

describe("SaturnPeriodsNative", () => {
  it("shows the active Sade Sati phase, progress, remedy and next window", () => {
    const { getByTestId, getByText } = renderWith(DATA, "2010-06-01");
    expect(getByTestId("saturn-hero").props.accessibilityLabel).toBe("saturn-status-sade_sati");
    expect(getByText("You are in Sade Sati")).toBeTruthy();
    expect(getByTestId("saturn-phase-label").props.children).toBe("Phase sade_sati_peak");
    expect(getByTestId("saturn-cycle-progress")).toBeTruthy();
    expect(getByTestId("saturn-remedy")).toBeTruthy();
    expect(getByTestId("saturn-next")).toBeTruthy();
  });

  it("marks past, active and upcoming phase rows", () => {
    const { getByTestId } = renderWith(DATA, "2010-06-01");
    const row = (id: string) => within(getByTestId(id));
    expect(row("saturn-phase-sade_sati_rising-2006-11-02").getByText("Past")).toBeTruthy();
    expect(row("saturn-phase-sade_sati_peak-2009-09-10").getByText("Active")).toBeTruthy();
    expect(row("saturn-phase-sade_sati_setting-2011-11-16").getByText("Upcoming")).toBeTruthy();
  });

  it("shows an active Dhaiya without the cycle progress bar", () => {
    const { getByTestId, queryByTestId, getAllByText } = renderWith(DATA, "2018-03-01");
    expect(getByTestId("saturn-hero").props.accessibilityLabel).toBe("saturn-status-dhaiya");
    expect(getAllByText("Ashtama Shani (8th from Moon)").length).toBeGreaterThan(0);
    expect(queryByTestId("saturn-cycle-progress")).toBeNull();
  });

  it("is clear between windows, with no remedy", () => {
    const { getByTestId, queryByTestId } = renderWith(DATA, "2025-01-01");
    expect(getByTestId("saturn-hero").props.accessibilityLabel).toBe("saturn-status-neutral");
    expect(queryByTestId("saturn-remedy")).toBeNull();
  });

  it("falls back for charts computed before saturn_periods existed", () => {
    const { getByTestId } = renderWith(null);
    expect(getByTestId("saturn-unavailable")).toBeTruthy();
  });
});
