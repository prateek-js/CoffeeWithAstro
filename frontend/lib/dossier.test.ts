import { buildDossierMarkdown, selectCurrentDasha } from "@/lib/dossier";
import type { DashaNode, RawChartData, RawChartPlanet } from "@/types/chart";
import type { StoredEvaluateResult } from "@/types/evaluate";

function makePlanet(overrides: Partial<RawChartPlanet>): RawChartPlanet {
  return {
    planet_id: 0,
    name: "Sun",
    longitude: 15,
    sign_index: 0,
    sign_name: "Aries",
    degree_in_sign: 15,
    nakshatra_index: 0,
    nakshatra_name: "Ashwini",
    pada: 1,
    retrograde: false,
    speed: 1,
    ...overrides,
  };
}

const MAHADASHAS: DashaNode[] = [
  {
    lord: "Ketu",
    start_date: "2000-01-01",
    end_date: "2007-01-01",
    antardashas: [
      { lord: "Ketu", start_date: "2000-01-01", end_date: "2000-08-01" },
      { lord: "Venus", start_date: "2000-08-01", end_date: "2007-01-01" },
    ],
  },
  {
    lord: "Venus",
    start_date: "2007-01-01",
    end_date: "2027-01-01",
    antardashas: [
      { lord: "Venus", start_date: "2007-01-01", end_date: "2010-01-01" },
      { lord: "Sun", start_date: "2010-01-01", end_date: "2012-01-01" },
      { lord: "Moon", start_date: "2012-01-01", end_date: "2027-01-01" },
    ],
  },
];

function makeChart(overrides: Partial<RawChartData> = {}): RawChartData {
  return {
    kundli_id: "kundli-1",
    house_system: "P",
    planets: [
      makePlanet({ name: "Sun", sign_name: "Leo", degree_in_sign: 12.3456 }),
      makePlanet({ name: "Moon", sign_name: "Cancer", degree_in_sign: 5.5 }),
      makePlanet({ name: "Ascendant", sign_name: "Libra", degree_in_sign: 1.2 }),
    ],
    house_cusps: {
      cusps: new Array(12).fill(0),
      ascendant: 180,
      mc: 90,
      house_system: "P",
      fallback: false,
    },
    divisional_charts: {},
    dashas: { dashas: MAHADASHAS },
    kp_cusps: [],
    kp_planet_sublords: [],
    kp_significators: {},
    chalit: [],
    ...overrides,
  };
}

const KUNDLI = {
  name: "Test Kundli",
  dateOfBirth: "1990-05-15T00:00:00.000Z",
  timeOfBirth: "10:30",
  placeOfBirth: "Mumbai, India",
};

const EVALUATE_RESULT: StoredEvaluateResult = {
  kundliId: "kundli-1",
  divisionalChart: "D1",
  generatedAt: "2026-01-01T00:00:00.000Z",
  results: {
    Career: [
      {
        id: "rule-1",
        user_id: "user-1",
        name: "Strong Career Rule",
        category_id: "cat-1",
        condition_tree: null,
        sentiment: "positive",
        strength: 8,
        summary: "A strong career indication.",
        is_admin_rule: true,
        created_at: "2026-01-01T00:00:00.000Z",
        updated_at: "2026-01-01T00:00:00.000Z",
      },
      {
        id: "rule-2",
        user_id: "user-1",
        name: "Minor Career Rule",
        category_id: "cat-1",
        condition_tree: null,
        sentiment: "neutral",
        strength: 3,
        summary: "A minor career note.",
        is_admin_rule: false,
        created_at: "2026-01-01T00:00:00.000Z",
        updated_at: "2026-01-01T00:00:00.000Z",
      },
    ],
  },
};

describe("selectCurrentDasha", () => {
  it("picks the mahadasha/antardasha window containing `now`", () => {
    const result = selectCurrentDasha(MAHADASHAS, new Date("2011-06-01T00:00:00.000Z"));
    expect(result).toEqual({ mahadashaLord: "Venus", antardashaLord: "Sun" });
  });

  it("clamps to the first chapter when `now` precedes every window", () => {
    const result = selectCurrentDasha(MAHADASHAS, new Date("1995-01-01T00:00:00.000Z"));
    expect(result.mahadashaLord).toBe("Ketu");
    expect(result.antardashaLord).toBe("Ketu");
  });

  it("clamps to the last chapter when `now` is beyond every window", () => {
    const result = selectCurrentDasha(MAHADASHAS, new Date("2030-01-01T00:00:00.000Z"));
    expect(result).toEqual({ mahadashaLord: "Venus", antardashaLord: "Moon" });
  });
});

describe("buildDossierMarkdown", () => {
  it("includes the kundli's name, DOB, and place of birth", () => {
    const markdown = buildDossierMarkdown({
      kundli: KUNDLI,
      chart: makeChart(),
      evaluateResult: EVALUATE_RESULT,
      now: new Date("2011-06-01T00:00:00.000Z"),
    });

    expect(markdown).toContain("# Test Kundli — Astrology Dossier");
    expect(markdown).toContain("May 15, 1990");
    expect(markdown).toContain("10:30");
    expect(markdown).toContain("Mumbai, India");
  });

  it("includes Sun/Moon/Ascendant sign and degree", () => {
    const markdown = buildDossierMarkdown({
      kundli: KUNDLI,
      chart: makeChart(),
      evaluateResult: null,
      now: new Date("2011-06-01T00:00:00.000Z"),
    });

    expect(markdown).toContain("## Chart Summary");
    expect(markdown).toContain("**Sun**: Leo 12.35°");
    expect(markdown).toContain("**Moon**: Cancer 5.50°");
    expect(markdown).toContain("**Ascendant**: Libra 1.20°");
  });

  it("includes the current mahadasha/antardasha lords", () => {
    const markdown = buildDossierMarkdown({
      kundli: KUNDLI,
      chart: makeChart(),
      evaluateResult: null,
      now: new Date("2011-06-01T00:00:00.000Z"),
    });

    expect(markdown).toContain("## Current Dasha");
    expect(markdown).toContain("**Mahadasha**: Venus");
    expect(markdown).toContain("**Antardasha**: Sun");
  });

  it("includes the most recent matched-rules result set when provided", () => {
    const markdown = buildDossierMarkdown({
      kundli: KUNDLI,
      chart: makeChart(),
      evaluateResult: EVALUATE_RESULT,
      now: new Date("2011-06-01T00:00:00.000Z"),
    });

    expect(markdown).toContain("## Matched Rules");
    expect(markdown).toContain("### Career");
    expect(markdown).toContain("Strong Career Rule");
    expect(markdown).toContain("Minor Career Rule");
    // Sorted by strength descending: the stronger rule appears first.
    expect(markdown.indexOf("Strong Career Rule")).toBeLessThan(
      markdown.indexOf("Minor Career Rule"),
    );
  });

  it("notes that no results are available when evaluateResult is absent", () => {
    const markdown = buildDossierMarkdown({
      kundli: KUNDLI,
      chart: makeChart(),
      evaluateResult: null,
      now: new Date("2011-06-01T00:00:00.000Z"),
    });

    expect(markdown).toContain("## Matched Rules");
    expect(markdown).toContain("No rule evaluation results are available yet.");
  });
});
