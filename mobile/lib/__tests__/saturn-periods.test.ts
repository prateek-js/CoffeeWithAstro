import type { DhaiyaWindow, SaturnPeriods, SaturnPhase } from "@/types/chart";

import { formatSpan, periodState, summarizeSaturn } from "../saturn-periods";

function phase(key: string, n: number, sign: string, start: string, end: string): SaturnPhase {
  return {
    phase_key: key,
    phase: key,
    phase_number: n,
    house_from_moon: n === 1 ? 12 : n === 2 ? 1 : 2,
    severity: n === 2 ? 3 : 2,
    saturn_sign: sign,
    start_date: start,
    end_date: end,
    narrative: "n",
    remedy: { brew_method: "b", bean_origin: "o", mineral_note: "m" },
  };
}

const dhaiya = (key: string, start: string, end: string): DhaiyaWindow => ({
  ...phase(key, 1, "Leo", start, end),
  severity: 1,
  segments: [[start, end]],
});

const PERIODS: SaturnPeriods = {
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
    {
      cycle_number: 2,
      start_date: "2036-08-28",
      end_date: "2044-08-31",
      phases: [phase("sade_sati_rising", 1, "Leo", "2036-08-28", "2038-10-23")],
    },
  ],
  dhaiya: [dhaiya("dhaiya_8th", "2017-01-27", "2020-01-25"), dhaiya("dhaiya_4th", "2050-01-01", "2052-06-01")],
};

describe("periodState", () => {
  it("treats the end date as exclusive", () => {
    expect(periodState("2010-01-01", "2012-01-01", "2009-12-31")).toBe("upcoming");
    expect(periodState("2010-01-01", "2012-01-01", "2010-01-01")).toBe("current");
    expect(periodState("2010-01-01", "2012-01-01", "2011-12-31")).toBe("current");
    expect(periodState("2010-01-01", "2012-01-01", "2012-01-01")).toBe("past");
  });
});

describe("summarizeSaturn", () => {
  it("reports the active Sade Sati phase, cycle and the next window", () => {
    const s = summarizeSaturn(PERIODS, "2010-06-01");
    expect(s.status).toBe("sade_sati");
    expect(s.phase?.phase_key).toBe("sade_sati_peak");
    expect(s.cycle?.cycle_number).toBe(1);
    // 1307 of 2922 days elapsed.
    expect(s.cycleProgress).toBe(45);
    expect(s.next).toEqual({ kind: "dhaiya", label: "Ashtama Shani", start: "2017-01-27" });
  });

  it("reports an active Dhaiya", () => {
    const s = summarizeSaturn(PERIODS, "2018-03-01");
    expect(s.status).toBe("dhaiya");
    expect(s.phase?.phase_key).toBe("dhaiya_8th");
    expect(s.cycle).toBeNull();
    expect(s.cycleProgress).toBeNull();
    expect(s.daysRemaining).toBeGreaterThan(0);
  });

  it("is neutral between windows and points at the next one", () => {
    const s = summarizeSaturn(PERIODS, "2025-01-01");
    expect(s.status).toBe("neutral");
    expect(s.phase).toBeNull();
    expect(s.daysRemaining).toBeNull();
    expect(s.next?.start).toBe("2036-08-28");
  });

  it("stays in Sade Sati across a retrograde gap inside one cycle", () => {
    const gapped: SaturnPeriods = {
      ...PERIODS,
      sade_sati: [
        {
          cycle_number: 1,
          start_date: "2000-01-01",
          end_date: "2008-01-01",
          phases: [
            phase("sade_sati_rising", 1, "Leo", "2000-01-01", "2002-01-01"),
            phase("sade_sati_peak", 2, "Virgo", "2002-04-01", "2004-01-01"),
          ],
        },
      ],
    };
    const s = summarizeSaturn(gapped, "2002-02-01");
    expect(s.status).toBe("sade_sati");
    expect(s.phase?.phase_key).toBe("sade_sati_rising");
  });

  it("has no next window when none remain", () => {
    expect(summarizeSaturn(PERIODS, "2060-01-01").next).toBeNull();
  });
});

describe("formatSpan", () => {
  it("formats days, months and years", () => {
    expect(formatSpan(1)).toBe("1 day");
    expect(formatSpan(20)).toBe("20 days");
    expect(formatSpan(150)).toBe("5 mos");
    expect(formatSpan(365 * 7 + 183)).toBe("7 yrs 6 mos");
    expect(formatSpan(365 * 3)).toBe("3 yrs");
  });
});
