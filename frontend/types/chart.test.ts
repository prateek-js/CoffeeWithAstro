/**
 * Unit tests for the real `attachHouseNumbers`/`toChartData` derivation
 * logic in `./chart.ts`.
 *
 * These deliberately use a fixture shaped like an actual FastAPI
 * `ChartResponse`: `house_cusps.ascendant` is **tropical** (as
 * `backend/app/services/chart_service.py` genuinely returns it) while
 * `planets[].sign_index` is **sidereal** (Lahiri) — the same coordinate-
 * system mismatch a real API response has. If `attachHouseNumbers` were to
 * regress to comparing sidereal planet signs against the tropical
 * `house_cusps.ascendant` (as it originally did), this test would fail: the
 * expected `house_number`s below come from `chalit[].natal_house`, which is
 * one house higher than what that buggy tropical-vs-sidereal comparison
 * would produce for this fixture.
 */
import {
  attachHouseNumbers,
  toChartData,
  transitChartPlanets,
  type ChalitEntry,
  type HouseCusps,
  type RawChartData,
  type RawChartPlanet,
} from "./chart";

function rawPlanet(overrides: Partial<RawChartPlanet>): RawChartPlanet {
  return {
    planet_id: 0,
    name: "Sun",
    longitude: 0,
    sign_index: 0,
    sign_name: "Aries",
    degree_in_sign: 0,
    nakshatra_index: 0,
    nakshatra_name: "Ashwini",
    pada: 1,
    retrograde: false,
    speed: 1,
    ...overrides,
  };
}

// Modelled on the review's Delhi, 1990-06-15 10:30 reproduction:
// tropical Ascendant 221.94° (sign index 7, Scorpio) vs. sidereal
// (Lahiri) Ascendant 198.22° (sign index 6, Libra) — a one-sign shift.
const TROPICAL_HOUSE_CUSPS: HouseCusps = {
  cusps: [221.94, 251.94, 281.94, 311.94, 341.94, 11.94, 41.94, 71.94, 101.94, 131.94, 161.94, 191.94],
  ascendant: 221.94, // tropical -> sign index 7 (Scorpio)
  mc: 130.0,
  house_system: "P",
  fallback: false,
};

// sign_index values are sidereal (Lahiri), consistent with the backend's
// `planets` array. `chalit[].natal_house` values are the backend's own
// coordinate-consistent Whole Sign house numbers (sidereal Ascendant sign
// index 6 / Libra), taken from the review's comparison table.
const PLANETS: RawChartPlanet[] = [
  rawPlanet({ name: "Sun", sign_index: 2 }),
  rawPlanet({ name: "Moon", sign_index: 10 }),
  rawPlanet({ name: "Mars", sign_index: 11 }),
  rawPlanet({ name: "Ascendant", sign_index: 6 }),
];

const CHALIT: ChalitEntry[] = [
  { planet: "Sun", natal_house: 9, chalit_house: 9 },
  { planet: "Moon", natal_house: 5, chalit_house: 5 },
  { planet: "Mars", natal_house: 6, chalit_house: 6 },
  { planet: "Ascendant", natal_house: 1, chalit_house: 1 },
];

describe("attachHouseNumbers", () => {
  it("derives house_number from chalit[].natal_house, keyed by planet name", () => {
    const result = attachHouseNumbers(PLANETS, CHALIT);

    expect(result.map((p) => [p.name, p.house_number])).toEqual([
      ["Sun", 9],
      ["Moon", 5],
      ["Mars", 6],
      ["Ascendant", 1],
    ]);
  });

  it("does NOT reproduce the tropical-ascendant-vs-sidereal-planet bug", () => {
    // The buggy formula (tropical ascendant sign index 7 vs sidereal
    // planet sign indices) would have put the Ascendant in house 12 and
    // every other body one house earlier than the correct value.
    const result = attachHouseNumbers(PLANETS, CHALIT);
    const ascendant = result.find((p) => p.name === "Ascendant");

    expect(ascendant?.house_number).toBe(1);
    expect(ascendant?.house_number).not.toBe(12);
  });

  it("throws if a planet has no matching chalit entry", () => {
    const planetsWithUnknown = [rawPlanet({ name: "Chiron", sign_index: 0 })];

    expect(() => attachHouseNumbers(planetsWithUnknown, CHALIT)).toThrow(
      /no chalit entry found for planet "Chiron"/,
    );
  });
});

describe("toChartData", () => {
  it("attaches chalit-derived house numbers to every planet in a realistic ChartResponse fixture", () => {
    const raw: RawChartData = {
      kundli_id: "kundli-1",
      house_system: "P",
      planets: PLANETS,
      house_cusps: TROPICAL_HOUSE_CUSPS,
      divisional_charts: {},
      dashas: { dashas: [] },
      kp_cusps: [],
      kp_planet_sublords: [],
      kp_significators: {},
      chalit: CHALIT,
    };

    const chart = toChartData(raw);

    expect(chart.planets.map((p) => [p.name, p.house_number])).toEqual([
      ["Sun", 9],
      ["Moon", 5],
      ["Mars", 6],
      ["Ascendant", 1],
    ]);
    // Confirms toChartData is not silently falling back to the tropical
    // house_cusps.ascendant path: that comparison is on the fixture (sign
    // index 7) purely to prove it is present and unused by the derivation.
    expect(Math.floor(raw.house_cusps.ascendant / 30) % 12).toBe(7);
  });
});

describe("transitChartPlanets", () => {
  it("places transit planets whole-sign relative to the SIDEREAL natal Ascendant", () => {
    // Natal Ascendant sign_index 6 (sidereal Libra) → transits in Libra
    // land in house 1, Scorpio in house 2, etc. Sun (sign 2, Gemini) is
    // (2 - 6) mod 12 = 8 → house 9.
    const chart: RawChartData = {
      kundli_id: "kundli-1",
      house_system: "P",
      planets: PLANETS,
      house_cusps: TROPICAL_HOUSE_CUSPS,
      divisional_charts: {},
      dashas: { dashas: [] },
      kp_cusps: [],
      kp_planet_sublords: [],
      kp_significators: {},
      chalit: CHALIT,
      transit_planets: [
        rawPlanet({ name: "Saturn", sign_index: 6, retrograde: true }),
        rawPlanet({ name: "Sun", sign_index: 2, planet_id: 0 }),
        rawPlanet({ name: "Moon", sign_index: 9 }),
      ],
    };

    const result = transitChartPlanets(chart);

    expect(result?.map((p) => [p.name, p.house_number])).toEqual([
      ["Saturn", 1],
      ["Sun", 9],
      ["Moon", 4],
    ]);
  });

  it("does NOT anchor to the tropical house_cusps.ascendant", () => {
    // The tropical cusp fixture's Ascendant is sign index 7 (Scorpio);
    // anchoring there would put the sign-6 Saturn in house 12 instead of 1.
    const chart: RawChartData = {
      kundli_id: "kundli-1",
      house_system: "P",
      planets: PLANETS,
      house_cusps: TROPICAL_HOUSE_CUSPS,
      divisional_charts: {},
      dashas: { dashas: [] },
      kp_cusps: [],
      kp_planet_sublords: [],
      kp_significators: {},
      chalit: CHALIT,
      transit_planets: [rawPlanet({ name: "Saturn", sign_index: 6 })],
    };

    const result = transitChartPlanets(chart);

    expect(result?.[0].house_number).toBe(1);
    expect(result?.[0].house_number).not.toBe(12);
  });

  it("returns null when the chart carries no transit data", () => {
    const chart: RawChartData = {
      kundli_id: "kundli-1",
      house_system: "P",
      planets: PLANETS,
      house_cusps: TROPICAL_HOUSE_CUSPS,
      divisional_charts: {},
      dashas: { dashas: [] },
      kp_cusps: [],
      kp_planet_sublords: [],
      kp_significators: {},
      chalit: CHALIT,
    };

    expect(transitChartPlanets(chart)).toBeNull();
    expect(
      transitChartPlanets({ ...chart, transit_planets: null }),
    ).toBeNull();
    expect(
      transitChartPlanets({ ...chart, transit_planets: [] }),
    ).toBeNull();
  });

  it("returns null when the natal chart has no Ascendant entry", () => {
    const chart: RawChartData = {
      kundli_id: "kundli-1",
      house_system: "P",
      planets: PLANETS.filter((p) => p.name !== "Ascendant"),
      house_cusps: TROPICAL_HOUSE_CUSPS,
      divisional_charts: {},
      dashas: { dashas: [] },
      kp_cusps: [],
      kp_planet_sublords: [],
      kp_significators: {},
      chalit: CHALIT,
      transit_planets: [rawPlanet({ name: "Saturn", sign_index: 6 })],
    };

    expect(transitChartPlanets(chart)).toBeNull();
  });

  it("carries the transit planet's own markers through untouched", () => {
    const chart: RawChartData = {
      kundli_id: "kundli-1",
      house_system: "P",
      planets: PLANETS,
      house_cusps: TROPICAL_HOUSE_CUSPS,
      divisional_charts: {},
      dashas: { dashas: [] },
      kp_cusps: [],
      kp_planet_sublords: [],
      kp_significators: {},
      chalit: CHALIT,
      transit_planets: [
        rawPlanet({
          name: "Mercury",
          sign_index: 0,
          retrograde: true,
          speed: -0.5,
        }),
      ],
    };

    const result = transitChartPlanets(chart);

    expect(result).toHaveLength(1);
    expect(result?.[0]).toMatchObject({
      name: "Mercury",
      house_number: 7,
      retrograde: true,
      speed: -0.5,
    });
  });
});
