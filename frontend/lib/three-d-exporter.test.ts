import {
  polarToCartesianSvg,
  generateAstrolabeSvg,
} from "@/lib/three-d-exporter";
import type { RawChartData, RawChartPlanet } from "@/types/chart";

describe("three-d-exporter", () => {
  describe("polarToCartesianSvg", () => {
    it("projects 0 degrees along the positive X direction from center", () => {
      const { x, y } = polarToCartesianSvg(300, 300, 100, 0);
      expect(x).toBeCloseTo(400);
      expect(y).toBeCloseTo(300);
    });

    it("projects 90 degrees along the positive Y direction (downward in SVG)", () => {
      const { x, y } = polarToCartesianSvg(300, 300, 100, 90);
      expect(x).toBeCloseTo(300);
      expect(y).toBeCloseTo(400);
    });

    it("projects 180 degrees along the negative X direction", () => {
      const { x, y } = polarToCartesianSvg(300, 300, 100, 180);
      expect(x).toBeCloseTo(200);
      expect(y).toBeCloseTo(300);
    });

    it("projects 270 degrees along the negative Y direction", () => {
      const { x, y } = polarToCartesianSvg(300, 300, 100, 270);
      expect(x).toBeCloseTo(300);
      expect(y).toBeCloseTo(200);
    });
  });

  describe("generateAstrolabeSvg", () => {
    const mockChart: RawChartData = {
      kundli_id: "k-1",
      house_system: "P",
      planets: [
        {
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
        },
        {
          planet_id: 1,
          name: "Jupiter",
          longitude: 125,
          sign_index: 4,
          sign_name: "Leo",
          degree_in_sign: 5,
          nakshatra_index: 9,
          nakshatra_name: "Magha",
          pada: 2,
          retrograde: false,
          speed: 0.2,
        },
      ],
      house_cusps: {
        cusps: [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330],
        ascendant: 0,
        mc: 90,
        house_system: "P",
        fallback: false,
      },
      divisional_charts: {},
      dashas: { dashas: [] },
      kp_cusps: [],
      kp_planet_sublords: [],
      kp_significators: {},
      chalit: [],
    };

    it("generates an SVG string containing zodiac divisions, house cusps, and planets", () => {
      const svg = generateAstrolabeSvg(mockChart, { size: 600 });

      expect(svg).toContain('<svg viewBox="0 0 600 600"');
      expect(svg).toContain("</svg>");

      // Checks zodiac sign labels (Aries/Mesha, Leo/Simha, etc.)
      expect(svg).toContain("Mes");
      expect(svg).toContain("Sim");
      expect(svg).toContain("Mee");

      // Checks all 12 house cusp labels
      for (let i = 1; i <= 12; i++) {
        expect(svg).toContain(`H${i}`);
      }

      // Checks planets
      expect(svg).toContain("Sun");
      expect(svg).toContain("Jup");
      expect(svg).toContain("☉");
      expect(svg).toContain("♃");

      // Checks observer center
      expect(svg).toContain("Lagna / Observer");
    });
  });
});
