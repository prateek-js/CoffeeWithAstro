import type { ChartData, RawChartPlanet } from "@/types/chart";
import { buildPublicSnapshot, chartLabel } from "./public-chart";

function rawPlanet(overrides: Partial<RawChartPlanet>): RawChartPlanet {
  return {
    planet_id: 1,
    name: "Moon",
    longitude: 45.123456,
    sign_index: 1,
    sign_name: "Taurus",
    degree_in_sign: 15.123456,
    nakshatra_index: 3,
    nakshatra_name: "Rohini",
    pada: 2,
    retrograde: false,
    speed: 12.123,
    ...overrides,
  };
}

const fullChart: ChartData = {
  kundli_id: "private-kundli-secret",
  house_system: "P",
  birth_timezone: "Asia/Kolkata",
  planets: [
    { ...rawPlanet({ planet_id: 0, name: "Ascendant", sign_index: 0, sign_name: "Aries" }), house_number: 1 },
    { ...rawPlanet({ name: "Moon" }), house_number: 2 },
    {
      ...rawPlanet({
        planet_id: 6, name: "Saturn", longitude: 195.98765, sign_index: 6,
        sign_name: "Libra", nakshatra_index: 14, nakshatra_name: "Swati", pada: 3,
        retrograde: true, speed: -0.001,
      }),
      house_number: 7,
    },
  ],
  house_cusps: { cusps: [0, 30], ascendant: 0.123456, mc: 90.98765, house_system: "P", fallback: false },
  divisional_charts: { D9: [rawPlanet({ name: "Sun", longitude: 123.456, sign_name: "Leo" })] },
  dashas: {
    dashas: [{
      lord: "Moon",
      start_date: "1990-05-15T06:30:00Z",
      end_date: "2000-05-15T06:30:00Z",
      antardashas: [{ lord: "Saturn", start_date: "1990-05-15", end_date: "1991-05-15" }],
    }],
  },
  kp_cusps: [],
  kp_planet_sublords: [],
  kp_significators: {},
  chalit: [],
};

describe("buildPublicSnapshot", () => {
  it("copies only birth year/city and reduced calculated fields", () => {
    const snapshot = buildPublicSnapshot({
      dateOfBirth: new Date("1990-05-15T00:00:00Z"),
      placeCity: "Mumbai, India",
      chart: {
        ...fullChart,
        ownerId: "root-owner-secret",
        latitude: 19.076,
        longitude: 72.8777,
        placeOfBirth: "1 Private Road, Mumbai 400001, India",
      } as ChartData,
    });
    expect(Object.keys(snapshot).sort()).toEqual([
      "ascSignIndex",
      "birthMahadashaLord",
      "birthYear",
      "moonNakshatraIndex",
      "moonSignIndex",
      "placeCity",
      "placementKeys",
      "planets",
    ].sort());
    expect(snapshot).toMatchObject({
      birthYear: 1990,
      placeCity: "Mumbai, India",
      ascSignIndex: 0,
      moonSignIndex: 1,
      moonNakshatraIndex: 3,
      birthMahadashaLord: "Moon",
    });
    expect(snapshot.planets).toEqual([
      { name: "Moon", signIndex: 1, house: 2, nakshatraIndex: 3, pada: 2, retrograde: false },
      { name: "Saturn", signIndex: 6, house: 7, nakshatraIndex: 14, pada: 3, retrograde: true },
    ]);
    expect(snapshot.placementKeys).toEqual([
      "Moon:sign:1", "Moon:house:2", "Saturn:sign:6", "Saturn:house:7",
    ]);
  });

  it("cannot leak private identifiers, exact fields or raw numeric precision through serialization", () => {
    const snapshot = buildPublicSnapshot({
      dateOfBirth: new Date("1990-05-15T00:00:00Z"),
      placeCity: "Mumbai, India",
      chart: fullChart,
    });
    const serialized = JSON.stringify(snapshot);
    for (const privateValue of [
      "private-kundli-secret", "1990-05-15T06:30", "Asia/Kolkata", "45.123456",
      "15.123456", "0.123456", "12.123", "D9", "antardashas", "start_date", "end_date",
    ]) {
      expect(serialized).not.toContain(privateValue);
    }
  });

  it.each([
    ["Moon", { ...fullChart, planets: fullChart.planets.filter((planet) => planet.name !== "Moon") }],
    ["Ascendant", { ...fullChart, planets: fullChart.planets.filter((planet) => planet.name !== "Ascendant") }],
    ["birth Dasha", { ...fullChart, dashas: { dashas: [] } }],
  ])("rejects an incomplete required %s", (_field, chart) => {
    expect(() => buildPublicSnapshot({
      dateOfBirth: new Date("1990-05-15T00:00:00Z"),
      placeCity: "Mumbai, India",
      chart,
    })).toThrow();
  });
});

describe("chartLabel", () => {
  it("is stable, neutral and unrelated to the private kundli id", () => {
    expect(chartLabel("public-id-one")).toBe(chartLabel("public-id-one"));
    expect(chartLabel("public-id-one")).toMatch(/^Chart [0-9A-F]{4}$/);
    expect(chartLabel("public-id-one")).not.toBe(chartLabel("public-id-two"));
    expect(chartLabel("public-id-one")).not.toContain("private");
  });
});
