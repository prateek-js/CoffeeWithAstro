import { buildNavataraReportData, extractNavataraInputs } from "@/lib/navatara-chart";
import type { DashaNode, RawChartPlanet } from "@/types/chart";

function planet(name: string, nakshatraIndex: number): RawChartPlanet {
  return {
    planet_id: 0,
    name,
    longitude: 0,
    sign_index: 0,
    sign_name: "Aries",
    degree_in_sign: 0,
    nakshatra_index: nakshatraIndex,
    nakshatra_name: "x",
    pada: 1,
    retrograde: false,
    speed: 1,
  };
}

const dashas: DashaNode[] = [
  {
    lord: "Mars",
    start_date: "2020-01-01",
    end_date: "2027-01-01",
    antardashas: [
      { lord: "Mars", start_date: "2020-01-01", end_date: "2022-01-01" },
      { lord: "Rahu", start_date: "2022-01-01", end_date: "2027-01-01" },
    ],
  },
];

// Pushya is index 7 (0-based) -> id 8.
const natal = { planets: [planet("Sun", 0), planet("Moon", 7)], dashas: { dashas } };
const NOW = new Date("2026-10-06T00:00:00Z");

describe("extractNavataraInputs", () => {
  it("converts the 0-based Moon index to a 1-based id and picks the active dasha", () => {
    const inputs = extractNavataraInputs(natal, null, NOW);
    expect(inputs.natalMoonNakshatraId).toBe(8);
    expect(inputs.activeDasha).toEqual({ mahadashaLord: "Mars", antardashaLord: "Rahu" });
    expect(inputs.transits).toBeNull();
  });

  it("returns a null Moon id when there is no Moon or its index is invalid", () => {
    expect(extractNavataraInputs({ planets: [planet("Sun", 0)], dashas: { dashas } }, null, NOW).natalMoonNakshatraId).toBeNull();
    expect(extractNavataraInputs({ planets: [planet("Moon", 40)], dashas: { dashas } }, null, NOW).natalMoonNakshatraId).toBeNull();
  });

  it("returns a null dasha for an empty or missing dasha tree", () => {
    expect(extractNavataraInputs({ planets: natal.planets, dashas: { dashas: [] } }, null, NOW).activeDasha).toBeNull();
    const noTree = { planets: natal.planets, dashas: undefined } as unknown as Parameters<typeof extractNavataraInputs>[0];
    expect(extractNavataraInputs(noTree, null, NOW).activeDasha).toBeNull();
  });

  it("keeps only the nine grahas with valid indexes from the transit snapshot", () => {
    const transit = {
      transit_planets: [planet("Saturn", 3), planet("Ascendant", 5), planet("Uranus", 9), planet("Moon", 99), planet("Moon", 11)],
    };
    expect(extractNavataraInputs(natal, transit, NOW).transits).toEqual([
      { planet: "Saturn", nakshatraId: 4 },
      { planet: "Moon", nakshatraId: 12 },
    ]);
  });

  it("returns null transits when the snapshot is absent or empty", () => {
    expect(extractNavataraInputs(natal, { transit_planets: null }, NOW).transits).toBeNull();
    expect(extractNavataraInputs(natal, { transit_planets: [] }, NOW).transits).toBeNull();
    expect(extractNavataraInputs(natal, { transit_planets: [planet("Ascendant", 1)] }, NOW).transits).toBeNull();
  });
});

describe("default clock", () => {
  it("falls back to the current time when `now` is omitted", () => {
    // Outcome depends on the real date; only assert it resolves to some dasha.
    expect(extractNavataraInputs(natal, null).activeDasha).not.toBeNull();
    expect(buildNavataraReportData(natal, null)?.hasDasha).toBe(true);
  });
});

describe("buildNavataraReportData", () => {
  it("returns null without a usable natal Moon", () => {
    expect(buildNavataraReportData({ planets: [], dashas: { dashas } }, null, NOW)).toBeNull();
  });

  it("builds the base table alone when dasha and transits are missing", () => {
    const data = buildNavataraReportData({ planets: natal.planets, dashas: { dashas: [] } }, null, NOW)!;
    expect(data).toMatchObject({
      natalMoonNakshatraId: 8,
      natalMoonNakshatraName: "Pushya",
      natalMoonNakshatraLord: "Saturn",
      activeDasha: null,
      transitMoon: null,
      energyRating: null,
      hasDasha: false,
      hasTransits: false,
    });
    expect(data.matrix).toHaveLength(9);
    expect(data.alerts.overallRiskLevel).toBe("SAFE");
  });

  it("combines dasha, transits and the Moon's energy rating", () => {
    // Mars MD is Tara 7 for Pushya -> CRITICAL. Transit Moon in Ashlesha (index 8 -> id 9) is Tara 2.
    const data = buildNavataraReportData(natal, { transit_planets: [planet("Moon", 8), planet("Jupiter", 0)] }, NOW)!;
    expect(data.hasDasha).toBe(true);
    expect(data.hasTransits).toBe(true);
    expect(data.alerts.overallRiskLevel).toBe("CRITICAL");
    expect(data.transitMoon).toMatchObject({ taraIndex: 2, taraName: "Sampat" });
    expect(data.energyRating?.summary).toBe("Sampat - 2nd Tara (Cycle 1): Favorable for Wealth & Prosperity");
    const chips = data.matrix.flatMap((r) => r.cells).flatMap((c) => c.placements.map((p) => p.label));
    expect(chips).toEqual(expect.arrayContaining(["MD: Mars", "AD: Rahu", "Moon", "Jupiter"]));
  });

  it("dates every alert: Dasha periods from the dasha tree, transits from their current nakshatra", () => {
    const data = buildNavataraReportData(natal, { transit_planets: [planet("Moon", 8), planet("Saturn", 13)] }, NOW)!;

    expect(data.activeDasha).toMatchObject({
      mahadashaDateRange: "Jan 1, 2020 – Jan 1, 2027",
      mahadashaRemainingText: "changes in 3 mos",
      antardashaDateRange: "Jan 1, 2022 – Jan 1, 2027",
    });

    // Mars MD (Tara 7) warning carries the Mahadasha window only.
    const marsWarning = data.alerts.warnings.find((w) => w.planetOrDasha === "Mahadasha: Mars")!;
    expect(marsWarning.windows).toEqual([
      { label: "Mahadasha", range: "Jan 1, 2020 – Jan 1, 2027", remaining: "changes in 3 mos" },
    ]);

    // Rahu AD (Tara 8) is a favorable window with its own Antardasha span.
    const rahu = data.alerts.favorableHighlights.find((h) => h.planetOrDasha === "Antardasha: Rahu")!;
    expect(rahu.windows).toMatchObject([{ label: "Antardasha", range: "Jan 1, 2022 – Jan 1, 2027" }]);

    // Transiting Moon (Tara 2) and Saturn (Tara 7) carry a Transit window with a countdown.
    const moon = data.alerts.favorableHighlights.find((h) => h.planetOrDasha === "Moon")!;
    expect(moon.windows).toHaveLength(1);
    expect(moon.windows[0]).toMatchObject({ label: "Transit", remaining: expect.stringMatching(/^leaves in /) });
    expect(moon.windows[0].range).toMatch(/ – /);
    const saturn = data.alerts.warnings.find((w) => w.planetOrDasha === "Saturn")!;
    expect(saturn.windows[0].label).toBe("Transit");
  });

  it("describes an already-ended Mahadasha as ended rather than upcoming", () => {
    const data = buildNavataraReportData(natal, null, new Date("2027-06-01T00:00:00Z"))!;
    expect(data.activeDasha?.mahadashaRemainingText).toBe("ends on Jan 1, 2027");
  });

  it("has no transit Moon rating when the snapshot lacks the Moon", () => {
    const data = buildNavataraReportData(natal, { transit_planets: [planet("Saturn", 0)] }, NOW)!;
    expect(data.hasTransits).toBe(true);
    expect(data.transitMoon).toBeNull();
    expect(data.energyRating).toBeNull();
  });
});
