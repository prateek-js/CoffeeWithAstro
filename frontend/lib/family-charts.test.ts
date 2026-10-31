import {
  MAX_FAMILY_MEMBERS,
  defaultFamilySelection,
  familySigns,
  familyVargaPlanets,
  formatBirthDate,
  parseFamilySelection,
  toggleFamilyMember,
  vargaLabel,
} from "./family-charts";
import type { ChartData, ChartPlanet, RawChartPlanet } from "@/types/chart";

function raw(name: string, signIndex: number, id = 0): RawChartPlanet {
  return {
    planet_id: id,
    name,
    longitude: signIndex * 30 + 5,
    sign_index: signIndex,
    sign_name: ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"][signIndex],
    degree_in_sign: 5,
    nakshatra_index: 0,
    nakshatra_name: "Ashwini",
    pada: 1,
    retrograde: false,
    speed: 1,
  };
}

const chart = {
  kundli_id: "k1",
  planets: [
    { ...raw("Ascendant", 1, -1), house_number: 1 },
    { ...raw("Sun", 3, 0), house_number: 3 },
  ] as ChartPlanet[],
  divisional_charts: {
    D1: [raw("Ascendant", 0), raw("Sun", 0)],
    D9: [raw("Ascendant", 4, -1), raw("Sun", 6, 0)],
  },
} as unknown as ChartData;

describe("defaultFamilySelection", () => {
  it("puts the active chart first and caps at the member limit", () => {
    expect(defaultFamilySelection(["a", "b", "c", "d", "e"], "c")).toEqual(["c", "a", "b", "d"]);
    expect(defaultFamilySelection(["a", "b", "c", "d", "e"], null)).toEqual(["a", "b", "c", "d"]);
  });

  it("ignores an active id that is not one of the charts", () => {
    expect(defaultFamilySelection(["a", "b"], "gone")).toEqual(["a", "b"]);
  });
});

describe("parseFamilySelection", () => {
  const valid = ["a", "b", "c", "d", "e"];

  it("returns null when nothing usable was stored", () => {
    expect(parseFamilySelection(null, valid)).toBeNull();
    expect(parseFamilySelection("not json", valid)).toBeNull();
    expect(parseFamilySelection('{"a":1}', valid)).toBeNull();
  });

  it("returns null when every stored chart has been deleted", () => {
    expect(parseFamilySelection('["x","y"]', valid)).toBeNull();
  });

  it("keeps an intentionally empty selection", () => {
    expect(parseFamilySelection("[]", valid)).toEqual([]);
  });

  it("drops deleted charts, duplicates and non-strings, in stored order", () => {
    expect(parseFamilySelection('["b","x","b",7,"a"]', valid)).toEqual(["b", "a"]);
  });

  it("never returns more than the limit", () => {
    expect(parseFamilySelection('["a","b","c","d","e"]', valid)).toHaveLength(MAX_FAMILY_MEMBERS);
  });
});

describe("toggleFamilyMember", () => {
  it("removes a selected member", () => {
    expect(toggleFamilyMember(["a", "b"], "a")).toEqual(["b"]);
  });

  it("appends a new member", () => {
    expect(toggleFamilyMember(["a"], "b")).toEqual(["a", "b"]);
  });

  it("refuses a fifth member but still lets one be removed", () => {
    const full = ["a", "b", "c", "d"];
    expect(toggleFamilyMember(full, "e")).toEqual(full);
    expect(toggleFamilyMember(full, "d")).toEqual(["a", "b", "c"]);
  });
});

describe("familyVargaPlanets", () => {
  it("uses the natal planets for D1 (the backend's D1 entry has zeroed degrees)", () => {
    expect(familyVargaPlanets(chart, "D1")).toBe(chart.planets);
  });

  it("derives whole-sign houses from the varga's own Ascendant", () => {
    const d9 = familyVargaPlanets(chart, "D9");
    expect(d9?.find((p) => p.name === "Ascendant")?.house_number).toBe(1);
    // Sun in Libra (6), varga Ascendant in Leo (4): third house.
    expect(d9?.find((p) => p.name === "Sun")?.house_number).toBe(3);
  });

  it("returns null for a varga missing from the payload", () => {
    expect(familyVargaPlanets(chart, "D60")).toBeNull();
  });
});

describe("familySigns", () => {
  it("reads Lagna, Moon and Sun signs, with null for what is missing", () => {
    expect(familySigns(chart.planets)).toEqual({ lagna: "Taurus", moon: null, sun: "Cancer" });
  });
});

describe("labels", () => {
  it("names a varga, falling back to its id", () => {
    expect(vargaLabel("D9")).toBe("D9 Navamsa");
    expect(vargaLabel("D99")).toBe("D99");
  });

  it("formats the birth date in UTC so it cannot shift a day", () => {
    expect(formatBirthDate("1990-03-04T00:00:00.000Z")).toBe("Mar 4, 1990");
    expect(formatBirthDate("garbage")).toBe("garbage");
  });
});
