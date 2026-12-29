import {
  AAKASH_CITIES,
  DEFAULT_AAKASH_CITY,
  azimuthToCompass,
  buildAakashSky,
  computeSiderealLagna,
  eclipticToHorizontal,
  filterAakashCities,
} from "./aakash-sky";
import { dateToJulianDay } from "./moon-transit-engine";

describe("aakash-sky engine", () => {
  const bengaluru = DEFAULT_AAKASH_CITY;
  const newYork = AAKASH_CITIES.find((c) => c.id === "new-york")!;

  it("places the Sun high above the horizon at local solar noon in Bengaluru and below at local midnight", () => {
    // Bengaluru is UTC+5:30 (~77.6°E). Solar noon is ~06:45 UTC; solar midnight is ~18:45 UTC.
    const noonUtc = new Date("2026-03-21T06:45:00Z");
    const midnightUtc = new Date("2026-03-21T18:45:00Z");

    const noonSky = buildAakashSky(noonUtc, bengaluru);
    const midnightSky = buildAakashSky(midnightUtc, bengaluru);

    const noonSun = noonSky.bodies.find((b) => b.name === "Sun")!;
    const midnightSun = midnightSky.bodies.find((b) => b.name === "Sun")!;

    expect(noonSun.aboveHorizon).toBe(true);
    expect(noonSun.altitudeDeg).toBeGreaterThan(60);
    expect(noonSky.skyPhase).toBe("day");

    expect(midnightSun.aboveHorizon).toBe(false);
    expect(midnightSun.altitudeDeg).toBeLessThan(-60);
    expect(midnightSky.skyPhase).toBe("night");
  });

  it("produces different local sky orientations for Bengaluru vs New York at the same instant", () => {
    const instant = new Date("2026-06-21T07:00:00Z");
    const blr = buildAakashSky(instant, bengaluru);
    const nyc = buildAakashSky(instant, newYork);

    // At 07:00 UTC: ~12:30 PM in Bengaluru (Sun high), ~3:00 AM in New York (Sun below horizon)
    const blrSun = blr.bodies.find((b) => b.name === "Sun")!;
    const nycSun = nyc.bodies.find((b) => b.name === "Sun")!;

    expect(blrSun.aboveHorizon).toBe(true);
    expect(nycSun.aboveHorizon).toBe(false);
    expect(blr.lagna.signName).not.toBe(nyc.lagna.signName);

    // Global sidereal positions (e.g. Moon rashi and nakshatra) stay identical across cities
    expect(blr.moon.signName).toBe(nyc.moon.signName);
    expect(blr.moon.nakshatraName).toBe(nyc.moon.nakshatraName);
  });

  it("returns all 9 Vedic grahas, 27 nakshatras, 12 rashis, and 72 ecliptic arc samples", () => {
    const sky = buildAakashSky(new Date("2026-12-01T09:15:00Z"), bengaluru);

    expect(sky.bodies).toHaveLength(9);
    expect(sky.bodies.map((b) => b.name)).toEqual([
      "Sun",
      "Moon",
      "Mars",
      "Mercury",
      "Jupiter",
      "Venus",
      "Saturn",
      "Rahu",
      "Ketu",
    ]);
    expect(sky.nakshatras).toHaveLength(27);
    expect(sky.nakshatras.filter((n) => n.isMoonNakshatra)).toHaveLength(1);
    expect(sky.rashis).toHaveLength(12);
    expect(sky.eclipticArc).toHaveLength(72);

    // Rahu & Ketu are nodes and excluded from physical aboveHorizonBodies list
    expect(sky.aboveHorizonBodies.every((b) => !b.isNode && b.aboveHorizon)).toBe(true);
  });

  it("computes valid Lagna and horizontal coordinates across latitudes", () => {
    const jd = dateToJulianDay(new Date("2026-09-22T12:00:00Z"));
    const lagna = computeSiderealLagna(jd, 12.9716, 77.5946);
    expect(lagna.siderealLon).toBeGreaterThanOrEqual(0);
    expect(lagna.siderealLon).toBeLessThan(360);
    expect(lagna.signIndex).toBeGreaterThanOrEqual(0);
    expect(lagna.signIndex).toBeLessThan(12);

    const horiz = eclipticToHorizontal(180, jd, 12.9716, 77.5946);
    expect(horiz.altitudeDeg).toBeGreaterThanOrEqual(-90);
    expect(horiz.altitudeDeg).toBeLessThanOrEqual(90);
    expect(horiz.azimuthDeg).toBeGreaterThanOrEqual(0);
    expect(horiz.azimuthDeg).toBeLessThan(360);
    expect(horiz.domeX).toBeGreaterThanOrEqual(-1);
    expect(horiz.domeX).toBeLessThanOrEqual(1);
  });

  it("maps compass azimuths accurately and filters cities case-insensitively", () => {
    expect(azimuthToCompass(0)).toBe("N");
    expect(azimuthToCompass(90)).toBe("E");
    expect(azimuthToCompass(180)).toBe("S");
    expect(azimuthToCompass(270)).toBe("W");

    const matches = filterAakashCities("mumbai");
    expect(matches.some((c) => c.id === "mumbai")).toBe(true);
    expect(filterAakashCities("").length).toBe(AAKASH_CITIES.length);
  });
});
