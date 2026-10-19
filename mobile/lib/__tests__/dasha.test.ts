import {
  formatDashaDate,
  formatDashaDuration,
  getSubPeriods,
  isDashaActive,
  localTodayIso,
} from "../dasha";

describe("isDashaActive", () => {
  it("includes the start day and excludes the end day", () => {
    expect(isDashaActive("2010-01-01", "2012-01-01", "2009-12-31")).toBe(false);
    expect(isDashaActive("2010-01-01", "2012-01-01", "2010-01-01")).toBe(true);
    expect(isDashaActive("2010-01-01", "2012-01-01", "2011-12-31")).toBe(true);
    expect(isDashaActive("2010-01-01", "2012-01-01", "2012-01-01")).toBe(false);
  });

  it("only one of two adjacent periods is active on the boundary day", () => {
    const a = isDashaActive("2010-01-01", "2012-01-01", "2012-01-01");
    const b = isDashaActive("2012-01-01", "2014-01-01", "2012-01-01");
    expect([a, b]).toEqual([false, true]);
  });
});

describe("localTodayIso", () => {
  it("uses local calendar fields, not UTC", () => {
    expect(localTodayIso(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
    expect(localTodayIso(new Date(2026, 11, 31, 0, 1))).toBe("2026-12-31");
  });
});

describe("getSubPeriods", () => {
  it("returns whichever child level is present", () => {
    const leaf = { lord: "Sun", start_date: "2020-01-01", end_date: "2020-02-01" };
    expect(getSubPeriods({ ...leaf, antardashas: [leaf] })).toHaveLength(1);
    expect(getSubPeriods({ ...leaf, pratyantars: [leaf, leaf] })).toHaveLength(2);
    expect(getSubPeriods({ ...leaf, suksmas: [leaf] })).toHaveLength(1);
    expect(getSubPeriods({ ...leaf, pranas: [leaf] })).toHaveLength(1);
    expect(getSubPeriods(leaf)).toEqual([]);
  });
});

describe("formatters", () => {
  it("formats dates", () => {
    expect(formatDashaDate("2024-01-15")).toBe("Jan 15, 2024");
  });
  it("formats durations", () => {
    expect(formatDashaDuration("2010-01-01", "2010-01-21")).toBe("20 days");
    expect(formatDashaDuration("2010-01-01", "2010-06-01")).toBe("5 mos");
    expect(formatDashaDuration("2010-01-01", "2029-01-01")).toBe("19 yrs");
    expect(formatDashaDuration("2012-01-01", "2010-01-01")).toBe("");
  });
});
