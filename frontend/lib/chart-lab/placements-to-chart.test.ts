import { parseChartText, type PlanetName } from "./parse-chart-text";
import { fillTheRest, placementsToChartPlanets } from "./placements-to-chart";

function one(result: ReturnType<typeof placementsToChartPlanets>, name: string) {
  const planet = result.planets.find((candidate) => candidate.name === name);
  if (!planet) throw new Error(`Missing ${name}`);
  return planet;
}

function sign(result: ReturnType<typeof parseChartText>, planet: PlanetName): number | null {
  return result.placements.find((placement) => placement.planet === planet)?.signIndex ?? null;
}

describe("placementsToChartPlanets", () => {
  it.each([
    [0, 9], [1, 10], [2, 11], [3, 0], [4, 1], [5, 2],
    [6, 3], [7, 4], [8, 5], [9, 6], [10, 7], [11, 8],
  ])("uses whole-sign houses for ascendant %i", (ascendant, expectedSunSign) => {
    const ascendantName = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"][ascendant];
    const parsed = parseChartText(`${ascendantName} ascendant, Sun in 10th`);
    const result = placementsToChartPlanets(parsed);
    expect(one(result, "Sun")).toMatchObject({ sign_index: expectedSunSign, house_number: 10 });
    expect(result.ascSignIndex).toBe(ascendant);
  });

  it("converts exact degrees, nakshatra/pada and retrograde state", () => {
    const result = placementsToChartPlanets(parseChartText(
      "Leo lagna, Sun 15° Virgo, Moon in Rohini pada 2, Saturn in Libra retrograde",
    ));
    expect(one(result, "Sun")).toMatchObject({
      longitude: 165,
      degree_in_sign: 15,
      sign_name: "Virgo",
      house_number: 2,
      nakshatra_index: 12,
      nakshatra_name: "Hasta",
      pada: 2,
      retrograde: false,
    });
    expect(one(result, "Moon")).toMatchObject({
      nakshatra_index: 3,
      nakshatra_name: "Rohini",
      pada: 2,
      sign_name: "Taurus",
      sign_index: 1,
    });
    expect(one(result, "Saturn").retrograde).toBe(true);
    expect(result.moonApproximate).toBe(true);
    expect(result.moonLongitude).toBeCloseTo(45, 8);
  });

  it("marks sign-only house, degree and nakshatra precision as unavailable", () => {
    const result = placementsToChartPlanets(parseChartText("Moon in Taurus"));
    expect(one(result, "Moon").precision).toEqual({ degree: false, house: false, nakshatra: false, approximateDegree: false });
  });

  it("uses the midpoint of the stated sign segment for a straddling nakshatra", () => {
    const result = placementsToChartPlanets(parseChartText("Moon in Taurus Mrigashira"));
    expect(one(result, "Moon")).toMatchObject({ sign_name: "Taurus", sign_index: 1 });
    expect(result.moonLongitude).toBeCloseTo(56.6666666667, 8);
    expect(result.moonApproximate).toBe(true);
  });

  it("does not invent a dasha longitude for a sign-only Moon", () => {
    const result = placementsToChartPlanets(parseChartText("Aries ascendant, Moon in Taurus"));
    expect(result.moonLongitude).toBeNull();
    expect(result.moonApproximate).toBe(false);
    expect(one(result, "Moon").longitude).toBe(45);
  });

  it("keeps Rahu and Ketu 180 degrees apart", () => {
    const result = placementsToChartPlanets(parseChartText("Aries ascendant, Rahu 5 degrees Cancer"));
    expect(one(result, "Rahu").longitude).toBe(95);
    expect(one(result, "Ketu").longitude).toBe(275);
  });

  it("omits unresolved houses and ambiguous straddling nakshatras", () => {
    const noAsc = placementsToChartPlanets(parseChartText("Moon in 5th house"));
    expect(noAsc.planets).toEqual([]);
    expect(noAsc.moonLongitude).toBeNull();

    const chitra = placementsToChartPlanets(parseChartText("Moon in Chitra"));
    expect(chitra.planets).toEqual([]);
    expect(chitra.moonLongitude).toBeNull();
  });
});

describe("fillTheRest", () => {
  function seededRandom(seed = 42) {
    let state = seed >>> 0;
    return () => {
      state = (1664525 * state + 1013904223) >>> 0;
      return state / 0x100000000;
    };
  }

  it("preserves typed placements, fills valid arrangements and reshuffles only its own additions", () => {
    const base = parseChartText("Sagittarius ascendant, Sun in Aries, Rahu in Gemini");
    const random = seededRandom();

    for (let iteration = 0; iteration < 200; iteration += 1) {
      const filled = fillTheRest(base, random);
      expect(filled.unplaced).toEqual([]);
      expect(filled.placements).toHaveLength(9);
      expect(sign(filled, "Sun")).toBe(0);
      expect(sign(filled, "Rahu")).toBe(2);
      expect(sign(filled, "Ketu")).toBe(8);
      expect(sign(filled, "Rahu")).not.toBeNull();
      expect((sign(filled, "Ketu")! - sign(filled, "Rahu")! + 12) % 12).toBe(6);
      expect(Math.min((sign(filled, "Mercury")! - 0 + 12) % 12, (0 - sign(filled, "Mercury")! + 12) % 12)).toBeLessThanOrEqual(1);
      expect(Math.min((sign(filled, "Venus")! - 0 + 12) % 12, (0 - sign(filled, "Venus")! + 12) % 12)).toBeLessThanOrEqual(2);
      expect(new Set(filled.filled)).not.toContain("Sun");
      expect(new Set(filled.filled)).not.toContain("Rahu");
      expect(new Set(filled.filled)).not.toContain("Ketu");

      const again = fillTheRest(filled, random);
      expect(again.filled).toEqual(filled.filled);
      expect(sign(again, "Sun")).toBe(0);
      expect(sign(again, "Rahu")).toBe(2);
      expect(sign(again, "Ketu")).toBe(8);
    }
  });

  it("chooses the Sun around an already placed Mercury", () => {
    const filled = fillTheRest(parseChartText("Mercury in Gemini"), seededRandom(7));
    const distance = Math.min(
      (sign(filled, "Sun")! - 2 + 12) % 12,
      (2 - sign(filled, "Sun")! + 12) % 12,
    );
    expect(distance).toBeLessThanOrEqual(1);
  });

  it("reports impossible typed constraints without moving them", () => {
    const base = parseChartText("Sun in Aries, Mercury in Gemini");
    const result = fillTheRest(base, seededRandom());
    expect(sign(result, "Sun")).toBe(0);
    expect(sign(result, "Mercury")).toBe(2);
    expect(result.conflicts.length).toBe(base.conflicts.length + 1);
    expect(result.conflicts.at(-1)?.message).toContain("Mercury");
    expect(result.unplaced).toEqual([]);
  });

  it("does not mutate the input result", () => {
    const base = parseChartText("Aries ascendant, Moon in Taurus");
    const before = JSON.stringify(base);
    fillTheRest(base, seededRandom());
    expect(JSON.stringify(base)).toBe(before);
  });
});
