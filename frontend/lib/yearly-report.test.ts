/**
 * Tests for the yearly report types + helpers (YR-09): bounds match the
 * backend's validation, tags carry theme-token classes only, date
 * formatting handles ISO dates, ranges and prose, and the print filename
 * is ASCII-safe.
 */
import {
  FUTURE_YEARS,
  type YearlyReportResult,
  detailSections,
  formatWhen,
  framingLabel,
  reportFileName,
  tagLabel,
  tagStyle,
  yearBounds,
} from "./yearly-report";

describe("yearBounds", () => {
  it("spans birthYear through currentYear + 5 (matching the backend)", () => {
    expect(FUTURE_YEARS).toBe(5);

    const bounds = yearBounds(1990, new Date("2026-11-12"));
    expect(bounds).toEqual({ min: 1990, max: 2031 });
  });

  it("moves with the current year", () => {
    expect(yearBounds(2000, new Date("2030-01-01")).max).toBe(2035);
  });

  it("allows a birth year in the future (a newborn's chart)", () => {
    const bounds = yearBounds(2032, new Date("2026-11-12"));
    expect(bounds.min).toBe(2032);
    expect(bounds.max).toBe(2031);
    // min > max renders as an empty picker rather than crashing.
  });
});

describe("framingLabel", () => {
  it("labels each framing", () => {
    expect(framingLabel("past")).toBe("Looking back");
    expect(framingLabel("current")).toBe("This year");
    expect(framingLabel("future")).toBe("Looking ahead");
  });
});

describe("tagStyle", () => {
  it("uses theme tokens, never hex colors", () => {
    for (const tag of ["strong", "moderate", "watchful"] as const) {
      expect(tagStyle(tag)).not.toMatch(/#[0-9a-fA-F]{3,8}/);
      expect(tagStyle(tag)).toContain("border");
    }
    expect(tagStyle("strong")).toContain("text-success");
    expect(tagStyle("watchful")).toContain("text-warning");
  });
});

describe("tagLabel", () => {
  it("capitalizes each tag", () => {
    expect(tagLabel("strong")).toBe("Strong");
    expect(tagLabel("moderate")).toBe("Moderate");
    expect(tagLabel("watchful")).toBe("Watchful");
  });
});

describe("formatWhen", () => {
  it("formats an ISO date", () => {
    expect(formatWhen("2026-07-14")).toBe("14 Jul 2026");
  });

  it("formats both ends of a range", () => {
    expect(formatWhen("2026-03-01 → 2026-08-30")).toBe("1 Mar 2026 → 30 Aug 2026");
  });

  it("passes prose through untouched", () => {
    expect(formatWhen("throughout 2026")).toBe("throughout 2026");
  });
});

describe("reportFileName", () => {
  it("builds an ascii slug filename", () => {
    expect(reportFileName("Prateek's Chart", 2026)).toBe("yearly-report-prateek-s-chart-2026");
  });

  it("falls back to 'chart' for an empty name", () => {
    expect(reportFileName("", 2026)).toBe("yearly-report-chart-2026");
    expect(reportFileName("   ", 2025)).toBe("yearly-report-chart-2025");
  });
});

describe("detailSections", () => {
  const section = (key: string) => ({ key, title: key, body: key });

  it("merges the written sections in reading order", () => {
    const result = {
      parashari: { sections: [section("a"), section("b")] },
      jaimini: { sections: [section("c")] },
    } as unknown as YearlyReportResult;
    expect(detailSections(result).map((s) => s.key)).toEqual(["a", "b", "c"]);
  });

  it("is empty when neither block has sections (degraded)", () => {
    const result = {
      parashari: { sections: [] },
      jaimini: { sections: [] },
    } as unknown as YearlyReportResult;
    expect(detailSections(result)).toEqual([]);
  });
});
