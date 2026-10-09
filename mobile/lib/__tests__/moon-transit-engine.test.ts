import { calculateTransitingPlanets } from "../moon-transit-engine";

// BUG-020: sidereal (Lahiri) longitudes from Swiss Ephemeris (backend
// `get_planet_positions_with_location`) and, where the planet's daily motion
// is clearly nonzero (> 0.06 deg/day), its motion: "R" retrograde, "D" direct,
// null when too close to a station to assert.
type Motion = "R" | "D" | null;
type Row = [number, Motion];

const REFERENCE: [string, Record<string, Row>][] = [
  ["2020-03-01T06:00:00Z", { mars: [255.3565, "D"], mercury: [308.4268, "R"], venus: [1.5777, "D"], jupiter: [265.4569, "D"], saturn: [274.0547, "D"] }],
  ["2020-09-22T06:00:00Z", { mars: [2.8903, "R"], mercury: [179.7141, "D"], venus: [113.6233, "D"], jupiter: [263.4018, null], saturn: [271.2351, null] }],
  ["2022-07-15T06:00:00Z", { mars: [12.7519, "D"], mercury: [86.7201, "D"], venus: [62.44, "D"], jupiter: [344.2463, null], saturn: [299.8386, null] }],
  ["2024-11-20T06:00:00Z", { mars: [100.214, "D"], mercury: [236.1096, "D"], venus: [255.8748, "D"], jupiter: [54.365, "R"], saturn: [318.5076, null] }],
  ["2026-10-09T06:00:00Z", { mars: [102.1928, "D"], mercury: [196.553, "D"], venus: [193.5605, "R"], jupiter: [116.7852, "D"], saturn: [346.6972, "R"] }],
  ["2028-02-10T06:00:00Z", { mars: [305.3987, "D"], mercury: [280.9003, "R"], venus: [339.0571, "D"], jupiter: [151.9537, "R"], saturn: [358.8134, "D"] }],
  ["2030-06-30T06:00:00Z", { mars: [64.7711, "D"], mercury: [81.3875, "D"], venus: [44.9463, "D"], jupiter: [203.8057, null], saturn: [39.2769, "D"] }],
  ["2032-09-05T06:00:00Z", { mars: [121.2295, "D"], mercury: [138.258, "D"], venus: [164.518, "D"], jupiter: [268.2486, null], saturn: [71.172, "D"] }],
  ["2034-12-12T06:00:00Z", { mars: [195.8359, "D"], mercury: [241.2215, "D"], venus: [190.8202, "D"], jupiter: [339.9742, null], saturn: [100.4227, null] }],
];

const TOLERANCE_DEG = 0.3;
const BODIES = ["Mars", "Mercury", "Venus", "Jupiter", "Saturn"] as const;

function angularDifference(a: number, b: number): number {
  return Math.abs(((a - b + 540) % 360) - 180);
}

describe("calculateTransitingPlanets accuracy vs Swiss Ephemeris (BUG-020)", () => {
  it.each(REFERENCE)("%s: Mars-Saturn longitude and retrograde state", (iso, expected) => {
    const { planets } = calculateTransitingPlanets(new Date(iso), 0);

    for (const body of BODIES) {
      const planet = planets.find((p) => p.name === body)!;
      const [longitude, motion] = expected[body.toLowerCase()];

      expect(angularDifference(planet.longitude, longitude)).toBeLessThan(TOLERANCE_DEG);
      expect(planet.isRetrograde).toBe(planet.speed < 0);
      if (motion === "R") expect(planet.isRetrograde).toBe(true);
      if (motion === "D") expect(planet.isRetrograde).toBe(false);
    }
  });

  it("covers every body in a retrograde phase at least once", () => {
    for (const body of BODIES) {
      expect(
        REFERENCE.some(([, expected]) => expected[body.toLowerCase()][1] === "R"),
      ).toBe(true);
    }
  });

  it("never marks the nodes retrograde", () => {
    const { planets } = calculateTransitingPlanets(new Date("2026-10-09T06:00:00Z"), 0);
    expect(planets.find((p) => p.name === "Rahu")!.isRetrograde).toBe(false);
    expect(planets.find((p) => p.name === "Ketu")!.isRetrograde).toBe(false);
  });
});
