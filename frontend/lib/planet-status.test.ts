import {
  angularSeparation,
  computeVedicDignity,
  formatPlanetDegree,
  getPlanetStatusInfo,
  getPlanetTooltipSummary,
  isPlanetCombust,
  isPlanetDebilitated,
  isPlanetExalted,
  isPlanetRetrograde,
} from "./planet-status";
import type { ChartPlanet } from "@/types/chart";

function mockPlanet(overrides: Partial<ChartPlanet>): ChartPlanet {
  return {
    planet_id: 0,
    name: "Sun",
    longitude: 10,
    sign_index: 0,
    sign_name: "Aries",
    degree_in_sign: 10,
    nakshatra_index: 0,
    nakshatra_name: "Ashwini",
    pada: 1,
    retrograde: false,
    speed: 1,
    house_number: 1,
    ...overrides,
  };
}

describe("planet-status", () => {
  describe("isPlanetRetrograde", () => {
    it("returns false for Rahu and Ketu even if retrograde flag is true", () => {
      expect(isPlanetRetrograde(mockPlanet({ name: "Rahu", retrograde: true }))).toBe(false);
      expect(isPlanetRetrograde(mockPlanet({ name: "Ketu", retrograde: true }))).toBe(false);
    });

    it("returns false for Ascendant", () => {
      expect(isPlanetRetrograde(mockPlanet({ name: "Ascendant", retrograde: true }))).toBe(false);
    });

    it("returns true for other retrograde planets like Saturn or Jupiter", () => {
      expect(isPlanetRetrograde(mockPlanet({ name: "Saturn", retrograde: true }))).toBe(true);
      expect(isPlanetRetrograde(mockPlanet({ name: "Jupiter", retrograde: true }))).toBe(true);
      expect(isPlanetRetrograde(mockPlanet({ name: "Mercury", retrograde: true }))).toBe(true);
    });

    it("returns false when retrograde flag is false or null", () => {
      expect(isPlanetRetrograde(mockPlanet({ name: "Saturn", retrograde: false }))).toBe(false);
      expect(isPlanetRetrograde(null)).toBe(false);
    });
  });

  describe("angularSeparation", () => {
    it("computes smallest angular distance correctly", () => {
      expect(angularSeparation(10, 15)).toBe(5);
      expect(angularSeparation(355, 5)).toBe(10);
      expect(angularSeparation(0, 180)).toBe(180);
      expect(angularSeparation(10, 200)).toBe(170);
    });
  });

  describe("isPlanetCombust", () => {
    const sun = mockPlanet({ name: "Sun", longitude: 45.0 });

    it("returns false for Sun, Rahu, Ketu, and Ascendant", () => {
      expect(isPlanetCombust(sun, [sun])).toBe(false);
      expect(isPlanetCombust(mockPlanet({ name: "Rahu", longitude: 45.0 }), [sun])).toBe(false);
      expect(isPlanetCombust(mockPlanet({ name: "Ketu", longitude: 45.0 }), [sun])).toBe(false);
      expect(isPlanetCombust(mockPlanet({ name: "Ascendant", longitude: 45.0 }), [sun])).toBe(false);
    });

    it("returns true when planet is within 8° of Sun", () => {
      const mercury = mockPlanet({ name: "Mercury", longitude: 50.0 }); // 5° diff
      expect(isPlanetCombust(mercury, [sun, mercury])).toBe(true);
    });

    it("returns true when planet crosses 0° Aries boundary within 8° of Sun", () => {
      const sunAtAries = mockPlanet({ name: "Sun", longitude: 2.0 });
      const venusAtPisces = mockPlanet({ name: "Venus", longitude: 358.0 }); // 4° diff
      expect(isPlanetCombust(venusAtPisces, [sunAtAries, venusAtPisces])).toBe(true);
    });

    it("returns false when planet is outside 8° of Sun", () => {
      const mars = mockPlanet({ name: "Mars", longitude: 60.0 }); // 15° diff
      expect(isPlanetCombust(mars, [sun, mars])).toBe(false);
    });

    it("respects explicit is_combust field if present", () => {
      const pTrue = mockPlanet({ name: "Saturn", longitude: 100.0, is_combust: true });
      expect(isPlanetCombust(pTrue, [sun])).toBe(true);

      const pFalse = mockPlanet({ name: "Mercury", longitude: 46.0, is_combust: false });
      expect(isPlanetCombust(pFalse, [sun])).toBe(false);
    });
  });

  describe("dignity checks", () => {
    it("identifies exalted Sun in Aries <= 10°", () => {
      const sunExalted = mockPlanet({ name: "Sun", sign_index: 0, degree_in_sign: 8.5 });
      expect(isPlanetExalted(sunExalted)).toBe(true);
      expect(isPlanetDebilitated(sunExalted)).toBe(false);
    });

    it("identifies debilitated Sun in Libra <= 10°", () => {
      const sunDebilitated = mockPlanet({ name: "Sun", sign_index: 6, degree_in_sign: 5.0 });
      expect(isPlanetDebilitated(sunDebilitated)).toBe(true);
      expect(isPlanetExalted(sunDebilitated)).toBe(false);
    });

    it("identifies exalted Jupiter in Cancer <= 5°", () => {
      const jup = mockPlanet({ name: "Jupiter", sign_index: 3, degree_in_sign: 4.2 });
      expect(isPlanetExalted(jup)).toBe(true);
      expect(isPlanetDebilitated(jup)).toBe(false);
    });

    it("identifies debilitated Jupiter in Capricorn <= 5°", () => {
      const jup = mockPlanet({ name: "Jupiter", sign_index: 9, degree_in_sign: 3.0 });
      expect(isPlanetDebilitated(jup)).toBe(true);
      expect(isPlanetExalted(jup)).toBe(false);
    });

    it("honors pre-computed dignity string if provided", () => {
      const p = mockPlanet({ name: "Venus", dignity: "exalted" });
      expect(isPlanetExalted(p)).toBe(true);
    });
  });

  describe("getPlanetStatusInfo and getPlanetTooltipSummary", () => {
    it("summarizes planet status and excludes Rahu from retrograde", () => {
      const sun = mockPlanet({ name: "Sun", longitude: 40 });
      const rahu = mockPlanet({ name: "Rahu", retrograde: true, degree_in_sign: 18.25, sign_name: "Aquarius" });
      const info = getPlanetStatusInfo(rahu, [sun, rahu]);
      expect(info.isRetrograde).toBe(false);

      const summary = getPlanetTooltipSummary(rahu, [sun, rahu]);
      expect(summary).toContain("Rahu");
      expect(summary).toContain("18.25° Aquarius");
      expect(summary).not.toContain("Retrograde");
    });

    it("includes multiple status tags when applicable", () => {
      const sun = mockPlanet({ name: "Sun", longitude: 10 });
      const saturn = mockPlanet({
        name: "Saturn",
        longitude: 195,
        sign_index: 6,
        sign_name: "Libra",
        degree_in_sign: 15.0,
        retrograde: true,
      });

      const info = getPlanetStatusInfo(saturn, [sun, saturn]);
      expect(info.isRetrograde).toBe(true);
      expect(info.isExalted).toBe(true);

      const summary = getPlanetTooltipSummary(saturn, [sun, saturn]);
      expect(summary).toContain("Saturn • 15.00° Libra • Retrograde, Exalted");
    });
  });
});
