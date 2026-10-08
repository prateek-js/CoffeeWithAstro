// Verbatim copy of frontend/lib/transit-lenses.test.ts - keep in sync.
import {
  BAV_BENEFIC_HOUSES,
  BAV_PLANET_KEYS,
  FAVORABLE_HOUSES,
  TRANSIT_PLANET_KEYS,
  VEDHA_HOUSES,
  bavScore,
  checkVedha,
  classifyConflict,
  computeNatalBav,
  computeTransitAnalytics,
  extractNatalBaselines,
  getActiveDashaLords,
  getHouseFromLagna,
  getHouseFromMoon,
  type NatalSigns,
  type TransitPlanetKey,
} from "@/lib/transit-lenses";
import { buildPlanetPosition, type PlanetaryPosition } from "@/lib/moon-transit-engine";
import type { ChartData, ChartPlanet } from "@/types/chart";

const EXPECTED_BAV_TOTALS = {
  sun: 48,
  moon: 49,
  mars: 39,
  mercury: 54,
  jupiter: 56,
  venus: 52,
  saturn: 39,
} as const;

describe("house offsets", () => {
  it("counts the transit sign from the reference sign, inclusive", () => {
    expect(getHouseFromLagna(0, 0)).toBe(1);
    expect(getHouseFromLagna(5, 0)).toBe(6);
    expect(getHouseFromLagna(0, 5)).toBe(8);
    expect(getHouseFromMoon(1, 1)).toBe(1);
    expect(getHouseFromMoon(0, 1)).toBe(12);
  });

  it("matches the spec example: Jupiter in sign 1 with Lagna sign 8 is house 6", () => {
    // Spec payload uses 1-based ids (lagna 8, jupiter 1); the formula is base-agnostic.
    expect(getHouseFromLagna(1, 8)).toBe(6);
    expect(getHouseFromMoon(1, 1)).toBe(1);
  });
});

describe("Ashtakavarga tables", () => {
  it("each planet's benefic-point total matches the classical figure", () => {
    for (const planet of BAV_PLANET_KEYS) {
      const total = Object.values(BAV_BENEFIC_HOUSES[planet]).reduce(
        (sum, houses) => sum + houses.length,
        0,
      );
      expect(total).toBe(EXPECTED_BAV_TOTALS[planet]);
    }
  });

  it("grand total is 337", () => {
    const grand = Object.values(EXPECTED_BAV_TOTALS).reduce((a, b) => a + b, 0);
    expect(grand).toBe(337);
  });

  const natal: NatalSigns = {
    sun: 4,
    moon: 1,
    mars: 9,
    mercury: 5,
    jupiter: 8,
    venus: 3,
    saturn: 10,
    lagna: 0,
  };

  it("the 12 sign scores of every planet sum to its table total and stay within 0-8", () => {
    const grid = computeNatalBav(natal);
    for (const planet of BAV_PLANET_KEYS) {
      expect(grid[planet]).toHaveLength(12);
      for (const score of grid[planet]) {
        expect(score).toBeGreaterThanOrEqual(0);
        expect(score).toBeLessThanOrEqual(8);
      }
      expect(grid[planet].reduce((a, b) => a + b, 0)).toBe(EXPECTED_BAV_TOTALS[planet]);
    }
  });

  it("scores a single sign from the contributors' benefic houses", () => {
    // Sun BAV in Sun's own sign: Sun contributes (house 1 in its list), ...
    const score = bavScore(natal, "sun", natal.sun);
    let expected = 0;
    for (const [contributor, houses] of Object.entries(BAV_BENEFIC_HOUSES.sun)) {
      const house = getHouseFromLagna(natal.sun, natal[contributor as keyof NatalSigns]);
      if (houses.includes(house)) expected += 1;
    }
    expect(score).toBe(expected);
  });
});

describe("Vedha", () => {
  function houses(overrides: Partial<Record<TransitPlanetKey, number>>) {
    const base = {} as Record<TransitPlanetKey, number>;
    // Park every body in house 2 (not a Vedha house for the cases below).
    for (const key of TRANSIT_PLANET_KEYS) base[key] = 2;
    return { ...base, ...overrides };
  }

  it("blocks Saturn in the 11th when another planet sits in the 5th", () => {
    const result = checkVedha("saturn", houses({ saturn: 11, jupiter: 5 }));
    expect(result).toEqual({ isBlocked: true, vedhaHouse: 5, blockedBy: ["jupiter"] });
  });

  it("does not block when the Vedha house is empty", () => {
    const result = checkVedha("saturn", houses({ saturn: 11 }));
    expect(result).toEqual({ isBlocked: false, vedhaHouse: 5, blockedBy: [] });
  });

  it("never blocks a planet outside a favorable house", () => {
    const result = checkVedha("saturn", houses({ saturn: 8, jupiter: 5 }));
    expect(result).toEqual({ isBlocked: false, vedhaHouse: null, blockedBy: [] });
  });

  it("exempts Sun<->Saturn and Moon<->Mercury", () => {
    expect(checkVedha("sun", houses({ sun: 3, saturn: 9 })).isBlocked).toBe(false);
    expect(checkVedha("saturn", houses({ saturn: 3, sun: 12 })).isBlocked).toBe(false);
    expect(checkVedha("moon", houses({ moon: 1, mercury: 5 })).isBlocked).toBe(false);
    expect(checkVedha("mercury", houses({ mercury: 2, moon: 5 })).isBlocked).toBe(false);
  });

  it("gives Rahu and Ketu no Vedha", () => {
    expect(checkVedha("rahu", houses({ rahu: 3, mars: 12 })).isBlocked).toBe(false);
    expect(checkVedha("ketu", houses({ ketu: 6, mars: 9 })).isBlocked).toBe(false);
  });

  it("every Vedha table key is a favorable house for that planet", () => {
    for (const [planet, table] of Object.entries(VEDHA_HOUSES)) {
      for (const house of Object.keys(table)) {
        expect(FAVORABLE_HOUSES[planet as TransitPlanetKey]).toContain(Number(house));
      }
    }
  });
});

describe("classifyConflict", () => {
  it("flags bittersweet, resilience and agreement", () => {
    expect(classifyConflict(true, false)).toBe("bittersweet");
    expect(classifyConflict(false, true)).toBe("resilience");
    expect(classifyConflict(true, true)).toBeNull();
    expect(classifyConflict(false, false)).toBeNull();
  });
});

describe("getActiveDashaLords", () => {
  const dashas = {
    dashas: [
      {
        lord: "Venus",
        start_date: "2020-01-01",
        end_date: "2040-01-01",
        antardashas: [
          { lord: "Venus", start_date: "2020-01-01", end_date: "2023-05-01" },
          { lord: "Sun", start_date: "2023-05-01", end_date: "2024-05-01" },
        ],
      },
    ],
  };

  it("finds the Maha and Antar lords running at a date", () => {
    expect(getActiveDashaLords(dashas, new Date("2023-08-01T00:00:00Z"))).toEqual({
      maha: "venus",
      antar: "sun",
    });
  });

  it("treats the end date as exclusive and the start as inclusive", () => {
    expect(getActiveDashaLords(dashas, new Date("2023-05-01T00:00:00Z")).antar).toBe("sun");
    expect(getActiveDashaLords(dashas, new Date("2023-04-30T23:59:59Z")).antar).toBe("venus");
  });

  it("returns nulls outside the computed span or with no data", () => {
    expect(getActiveDashaLords(dashas, new Date("2050-01-01T00:00:00Z"))).toEqual({
      maha: null,
      antar: null,
    });
    expect(getActiveDashaLords(undefined, new Date())).toEqual({ maha: null, antar: null });
  });
});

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

function makeChart(): ChartData {
  return {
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
          start_date: "2020-01-01",
          end_date: "2040-01-01",
          antardashas: [{ lord: "Mercury", start_date: "2024-01-01", end_date: "2027-01-01" }],
        },
      ],
    },
    kp_cusps: [],
    kp_planet_sublords: [],
    kp_significators: {},
    chalit: [],
  };
}

function positionsAt(signs: Record<string, number>): PlanetaryPosition[] {
  return TRANSIT_PLANET_KEYS.map((key) => {
    const name = key[0].toUpperCase() + key.slice(1);
    const sign = signs[key] ?? 0;
    return buildPlanetPosition(name, "*", sign * 30 + 5, 1, key === "jupiter", 0);
  });
}

describe("extractNatalBaselines", () => {
  it("reads the natal Ascendant and Moon signs", () => {
    const baselines = extractNatalBaselines(makeChart());
    expect(baselines.lagnaSignIndex).toBe(7);
    expect(baselines.moonSignIndex).toBe(0);
    expect(baselines.natalSigns?.saturn).toBe(10);
  });

  it("falls back to house_cusps.ascendant and reports no BAV inputs when planets are missing", () => {
    const chart = makeChart();
    chart.planets = chart.planets.filter((p) => p.name === "Moon");
    const baselines = extractNatalBaselines(chart);
    expect(baselines.lagnaSignIndex).toBe(7); // floor(215 / 30)
    expect(baselines.natalSigns).toBeNull();
  });
});

describe("computeTransitAnalytics", () => {
  const at = new Date("2025-06-01T00:00:00Z");

  it("derives both house lenses, BAV, dasha roles and conflicts per planet", () => {
    const chart = makeChart(); // lagna Scorpio (7), Moon Aries (0)
    const result = computeTransitAnalytics(
      positionsAt({ saturn: 11, jupiter: 4, sun: 0 }),
      chart,
      at,
    );

    const saturn = result.transits.saturn;
    expect(saturn.houseFromLagna).toBe(getHouseFromLagna(11, 7)); // 5
    expect(saturn.houseFromMoon).toBe(12);
    expect(saturn.dashaRole).toBe("maha");
    expect(result.transits.mercury.dashaRole).toBe("antar");
    expect(result.transits.venus.dashaRole).toBeNull();
    expect(saturn.bavScore).toBe(bavScore(extractNatalBaselines(chart).natalSigns!, "saturn", 11));
    expect(result.transits.rahu.bavScore).toBeNull();
    expect(result.transits.ketu.bavScore).toBeNull();
    expect(result.transits.jupiter.isRetrograde).toBe(true);
    expect(result.dasha).toEqual({ maha: "saturn", antar: "mercury" });
  });

  it("flags Vedha across the whole set and classifies lens conflicts", () => {
    const chart = makeChart(); // Moon sign 0 => house from Moon = sign + 1
    // Saturn sign 10 => 11th from Moon (favorable); Jupiter sign 4 => 5th from Moon (Vedha).
    const result = computeTransitAnalytics(positionsAt({ saturn: 10, jupiter: 4 }), chart, at);
    expect(result.transits.saturn.houseFromMoon).toBe(11);
    expect(result.transits.saturn.vedha).toEqual({
      isBlocked: true,
      vedhaHouse: 5,
      blockedBy: ["jupiter"],
    });
    // Saturn from Lagna (7): sign 10 -> house 4 (not favorable); from Moon 11 (favorable).
    expect(result.transits.saturn.interpretation).toEqual({
      lagnaFavorable: false,
      moonFavorable: true,
      conflict: "resilience",
    });
  });

  it("is independent of the reference sign the engine positions were built with", () => {
    const chart = makeChart();
    const a = computeTransitAnalytics(positionsAt({ saturn: 10 }), chart, at);
    const shifted = positionsAt({ saturn: 10 }).map((p) => ({ ...p, houseNumber: 9 }));
    const b = computeTransitAnalytics(shifted, chart, at);
    expect(b).toEqual(a);
  });
});
