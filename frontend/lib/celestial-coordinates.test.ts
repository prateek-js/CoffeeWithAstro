import {
  longitudeToCartesian,
  houseCuspsToCartesian,
  computePlanetPositions,
  ZODIAC_SIGNS,
  PLANET_STYLING,
} from "@/lib/celestial-coordinates";
import type { ChartPlanet } from "@/types/chart";

describe("celestial-coordinates", () => {
  describe("ZODIAC_SIGNS", () => {
    it("defines 12 zodiac signs each spanning 30 degrees", () => {
      expect(ZODIAC_SIGNS).toHaveLength(12);
      expect(ZODIAC_SIGNS[0].name).toBe("Aries");
      expect(ZODIAC_SIGNS[0].sanskrit).toBe("Mesha");
      expect(ZODIAC_SIGNS[0].startDeg).toBe(0);
      expect(ZODIAC_SIGNS[0].endDeg).toBe(30);

      expect(ZODIAC_SIGNS[11].name).toBe("Pisces");
      expect(ZODIAC_SIGNS[11].sanskrit).toBe("Meena");
      expect(ZODIAC_SIGNS[11].startDeg).toBe(330);
      expect(ZODIAC_SIGNS[11].endDeg).toBe(360);
    });
  });

  describe("longitudeToCartesian", () => {
    it("projects 0 degrees along the positive X-axis", () => {
      const [x, y, z] = longitudeToCartesian(0, 10, 0);
      expect(x).toBeCloseTo(10);
      expect(y).toBeCloseTo(0);
      expect(z).toBeCloseTo(0);
    });

    it("projects 90 degrees along the positive Z-axis", () => {
      const [x, y, z] = longitudeToCartesian(90, 10, 0);
      expect(x).toBeCloseTo(0);
      expect(y).toBeCloseTo(0);
      expect(z).toBeCloseTo(10);
    });

    it("projects 180 degrees along the negative X-axis", () => {
      const [x, y, z] = longitudeToCartesian(180, 10, 0);
      expect(x).toBeCloseTo(-10);
      expect(y).toBeCloseTo(0);
      expect(z).toBeCloseTo(0);
    });

    it("projects 270 degrees along the negative Z-axis", () => {
      const [x, y, z] = longitudeToCartesian(270, 10, 0);
      expect(x).toBeCloseTo(0);
      expect(y).toBeCloseTo(0);
      expect(z).toBeCloseTo(-10);
    });

    it("applies inclination offset along the Y-axis", () => {
      const [x, y, z] = longitudeToCartesian(0, 10, 30);
      expect(x).toBeCloseTo(10);
      expect(y).toBeCloseTo(5); // 10 * sin(30°) = 5
      expect(z).toBeCloseTo(0);
    });
  });

  describe("houseCuspsToCartesian", () => {
    it("projects 12 house cusp points around the sphere radius", () => {
      const mockCusps = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330];
      const result = houseCuspsToCartesian(mockCusps, 32);

      expect(result).toHaveLength(12);
      expect(result[0].house).toBe(1);
      expect(result[0].point[0]).toBeCloseTo(32);
      expect(result[3].house).toBe(4);
      expect(result[3].point[2]).toBeCloseTo(32);
    });
  });

  describe("computePlanetPositions", () => {
    it("maps chart planets to their custom styling and cartesian coordinates", () => {
      const mockPlanets: ChartPlanet[] = [
        {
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
          house_number: 1,
        },
        {
          planet_id: 1,
          name: "Moon",
          longitude: 90,
          sign_index: 3,
          sign_name: "Cancer",
          degree_in_sign: 0,
          nakshatra_index: 7,
          nakshatra_name: "Pushya",
          pada: 2,
          retrograde: false,
          speed: 13,
          house_number: 4,
        },
      ];

      const computed = computePlanetPositions(mockPlanets);
      expect(computed).toHaveLength(2);

      expect(computed[0].planet.name).toBe("Sun");
      expect(computed[0].styling.color).toBe(PLANET_STYLING.Sun.color);
      expect(computed[0].position[0]).toBeCloseTo(PLANET_STYLING.Sun.orbitRadius);

      expect(computed[1].planet.name).toBe("Moon");
      expect(computed[1].position[2]).toBeCloseTo(PLANET_STYLING.Moon.orbitRadius);
    });
  });
});
