import {
  aspectHousePairCounts,
  aspectNature,
  aspectNatureReason,
  aspectSourceHouseCounts,
  aspectSourceHouseNatures,
  aspectTargetHouseCounts,
  aspectTargetHouseNatures,
  aspectsCastFromHouse,
  DRISHTI_ASPECT_OFFSETS,
  drishtiHousesFrom,
  planetsAspectingHouse,
  type DrishtiAspect,
  type DrishtiSubject,
} from "@/lib/drishti";

function subject(name: string, house: number, longitude?: number): DrishtiSubject {
  return { name, house_number: house, longitude };
}

describe("DRISHTI_ASPECT_OFFSETS", () => {
  test("classical Parashari offsets are exact", () => {
    expect(DRISHTI_ASPECT_OFFSETS.Sun).toEqual([6]);
    expect(DRISHTI_ASPECT_OFFSETS.Moon).toEqual([6]);
    expect(DRISHTI_ASPECT_OFFSETS.Mercury).toEqual([6]);
    expect(DRISHTI_ASPECT_OFFSETS.Venus).toEqual([6]);
    expect(DRISHTI_ASPECT_OFFSETS.Mars).toEqual([3, 6, 7]); // 4th/7th/8th
    expect(DRISHTI_ASPECT_OFFSETS.Jupiter).toEqual([4, 6, 8]); // 5th/7th/9th
    expect(DRISHTI_ASPECT_OFFSETS.Saturn).toEqual([2, 6, 9]); // 3rd/7th/10th
    expect(DRISHTI_ASPECT_OFFSETS.Rahu).toEqual([4, 6, 8]); // 5th/7th/9th
    expect(DRISHTI_ASPECT_OFFSETS.Ketu).toEqual([4, 6, 8]);
  });

  test("every classical planet is covered", () => {
    const classical = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Rahu", "Ketu"];
    expect(Object.keys(DRISHTI_ASPECT_OFFSETS).sort()).toEqual(classical.sort());
  });
});

describe("drishtiHousesFrom", () => {
  test("7th aspect only for the Sun", () => {
    expect(drishtiHousesFrom("Sun", 1)).toEqual([7]);
    expect(drishtiHousesFrom("Sun", 5)).toEqual([11]);
  });

  test("Mars from Aries-house 1 casts on 4, 7, 8", () => {
    expect(drishtiHousesFrom("Mars", 1)).toEqual([4, 7, 8]);
  });

  test("Jupiter from house 1 casts on 5, 7, 9", () => {
    expect(drishtiHousesFrom("Jupiter", 1)).toEqual([5, 7, 9]);
  });

  test("Saturn from house 1 casts on 3, 7, 10", () => {
    expect(drishtiHousesFrom("Saturn", 1)).toEqual([3, 7, 10]);
  });

  test("wrap-around: Saturn from house 11 casts on 1 (3rd), 5 (7th), 8 (10th)", () => {
    expect(drishtiHousesFrom("Saturn", 11)).toEqual([1, 5, 8]);
  });

  test("wrap-around: Rahu from house 8 casts on 2 (7th), 4 (9th), 12 (5th)", () => {
    expect(drishtiHousesFrom("Rahu", 8)).toEqual([2, 4, 12]);
  });

  test("non-classical bodies cast no drishti", () => {
    expect(drishtiHousesFrom("Uranus", 1)).toEqual([]);
    expect(drishtiHousesFrom("Neptune", 1)).toEqual([]);
    expect(drishtiHousesFrom("Pluto", 1)).toEqual([]);
    expect(drishtiHousesFrom("Ascendant", 1)).toEqual([]);
    expect(drishtiHousesFrom("UnknownBody", 1)).toEqual([]);
  });
});

describe("planetsAspectingHouse", () => {
  test("finds aspects across the chart, sorted by planet name", () => {
    const planets: DrishtiSubject[] = [
      subject("Sun", 1),
      subject("Mars", 4), // 4th aspect → house 7
      subject("Jupiter", 10), // casts 5/7/9 → houses 2/4/6, never 7
    ];
    // House 7: Sun (7th from 1) and Mars (4th from 4).
    const result = planetsAspectingHouse(planets, 7);
    expect(result.map((r) => `${r.name} ${r.aspect} from H${r.fromHouse}`)).toEqual([
      "Mars 4th aspect from H4",
      "Sun 7th aspect from H1",
    ]);
  });

  test("Mars on the same house twice yields two entries (4th + 8th aspect)", () => {
    // Mars in house 4: 4th aspect → house 7, 8th aspect → house 11. Not same
    // house — instead use Mars in house 1: 4th → 4, 8th → 8. For a double hit
    // on ONE house we need distinct offsets landing on the same target, which
    // never happens for Mars (3,6,7 are distinct mod 12) — so assert the
    // single-aspect case and the sorted order instead.
    const planets: DrishtiSubject[] = [subject("Mars", 1)];
    expect(planetsAspectingHouse(planets, 4)).toEqual([
      expect.objectContaining({ name: "Mars", aspect: "4th aspect", fromHouse: 1 }),
    ]);
    expect(planetsAspectingHouse(planets, 8)).toEqual([
      expect.objectContaining({ name: "Mars", aspect: "8th aspect", fromHouse: 1 }),
    ]);
  });

  test("Rahu 5th/9th aspects plus Ketu 5th aspect, sorted by planet name", () => {
    const planets: DrishtiSubject[] = [
      subject("Ketu", 3), // 5th aspect → house 7
      subject("Rahu", 3), // 5th aspect → house 7, 9th → house 11
    ];
    const result = planetsAspectingHouse(planets, 7);
    expect(result.map((r) => r.name)).toEqual(["Ketu", "Rahu"]);
    expect(result[1].aspect).toBe("5th aspect");
  });

  test("occupants of the house never aspect it themselves", () => {
    const planets: DrishtiSubject[] = [subject("Saturn", 7)];
    expect(planetsAspectingHouse(planets, 7)).toEqual([]);
  });

  test("empty chart yields no aspects", () => {
    expect(planetsAspectingHouse([], 1)).toEqual([]);
  });

  test("attaches benefic/malefic nature to each aspect", () => {
    const planets: DrishtiSubject[] = [subject("Jupiter", 1), subject("Saturn", 10)];
    const result = planetsAspectingHouse(planets, 7);
    expect(result).toEqual([
      expect.objectContaining({ name: "Jupiter", nature: "positive" }),
      expect.objectContaining({ name: "Saturn", nature: "negative" }),
    ]);
  });

  test("attaches a human-readable reason for the nature of each aspect", () => {
    const planets: DrishtiSubject[] = [subject("Jupiter", 1), subject("Saturn", 10)];
    const result = planetsAspectingHouse(planets, 7);
    expect(result).toEqual([
      expect.objectContaining({ name: "Jupiter", natureReason: "Natural benefic" }),
      expect.objectContaining({ name: "Saturn", natureReason: "Natural malefic" }),
    ]);
  });
});

describe("aspectNature", () => {
  test("natural benefics are always positive", () => {
    expect(aspectNature("Jupiter", [])).toBe("positive");
    expect(aspectNature("Venus", [])).toBe("positive");
  });

  test("natural malefics are always negative", () => {
    expect(aspectNature("Sun", [])).toBe("negative");
    expect(aspectNature("Mars", [])).toBe("negative");
    expect(aspectNature("Saturn", [])).toBe("negative");
    expect(aspectNature("Rahu", [])).toBe("negative");
    expect(aspectNature("Ketu", [])).toBe("negative");
  });

  test("Moon is positive when waxing (ahead of the Sun) and negative when waning", () => {
    const waxing = [subject("Moon", 1, 100), subject("Sun", 1, 10)];
    expect(aspectNature("Moon", waxing)).toBe("positive");

    const waning = [subject("Moon", 1, 10), subject("Sun", 1, 100)];
    expect(aspectNature("Moon", waning)).toBe("negative");
  });

  test("Moon defaults to positive when longitude data is unavailable", () => {
    expect(aspectNature("Moon", [subject("Moon", 1), subject("Sun", 1)])).toBe("positive");
  });

  test("Mercury is positive unless conjunct a natural malefic in the same house", () => {
    const unafflicted = [subject("Mercury", 5), subject("Jupiter", 5)];
    expect(aspectNature("Mercury", unafflicted)).toBe("positive");

    const afflicted = [subject("Mercury", 5), subject("Mars", 5)];
    expect(aspectNature("Mercury", afflicted)).toBe("negative");
  });

  test("unknown/outer bodies default to positive", () => {
    expect(aspectNature("Uranus", [])).toBe("positive");
  });
});

describe("aspectNatureReason", () => {
  test("natural benefics and malefics report their fixed classification", () => {
    expect(aspectNatureReason("Jupiter", [])).toBe("Natural benefic");
    expect(aspectNatureReason("Venus", [])).toBe("Natural benefic");
    expect(aspectNatureReason("Saturn", [])).toBe("Natural malefic");
  });

  test("Moon's reason names its paksha", () => {
    const waxing = [subject("Moon", 1, 100), subject("Sun", 1, 10)];
    expect(aspectNatureReason("Moon", waxing)).toBe("Waxing Moon (Shukla Paksha)");

    const waning = [subject("Moon", 1, 10), subject("Sun", 1, 100)];
    expect(aspectNatureReason("Moon", waning)).toBe("Waning Moon (Krishna Paksha)");
  });

  test("Mercury's reason names the affliction, or lack thereof", () => {
    const unafflicted = [subject("Mercury", 5), subject("Jupiter", 5)];
    expect(aspectNatureReason("Mercury", unafflicted)).toBe("Unafflicted");

    const afflicted = [subject("Mercury", 5), subject("Mars", 5)];
    expect(aspectNatureReason("Mercury", afflicted)).toBe("Conjunct a natural malefic in its own house");
  });

  test("unknown/outer bodies get a generic reason", () => {
    expect(aspectNatureReason("Uranus", [])).toBe("Not a classical benefic or malefic");
  });
});

describe("aspectSourceHouseNatures", () => {
  test("groups aspects by source house", () => {
    const aspects: DrishtiAspect[] = [
      { name: "Jupiter", aspect: "5th aspect", fromHouse: 3, nature: "positive", natureReason: "Natural benefic" },
      { name: "Saturn", aspect: "10th aspect", fromHouse: 9, nature: "negative", natureReason: "Natural malefic" },
    ];
    const result = aspectSourceHouseNatures(aspects);
    expect(result.get(3)).toBe("positive");
    expect(result.get(9)).toBe("negative");
  });

  test("returns mixed when a house casts both a positive and negative aspect", () => {
    const aspects: DrishtiAspect[] = [
      { name: "Jupiter", aspect: "5th aspect", fromHouse: 3, nature: "positive", natureReason: "Natural benefic" },
      { name: "Mars", aspect: "4th aspect", fromHouse: 3, nature: "negative", natureReason: "Natural malefic" },
    ];
    expect(aspectSourceHouseNatures(aspects).get(3)).toBe("mixed");
  });
});

describe("aspectSourceHouseCounts", () => {
  test("counts one distinct planet per source house", () => {
    const aspects: DrishtiAspect[] = [
      { name: "Sun", aspect: "7th aspect", fromHouse: 1, nature: "negative", natureReason: "Natural malefic" },
    ];
    expect(aspectSourceHouseCounts(aspects).get(1)).toBe(1);
  });

  test("counts multiple planets aspecting from the same house", () => {
    const aspects: DrishtiAspect[] = [
      { name: "Mars", aspect: "4th aspect", fromHouse: 3, nature: "negative", natureReason: "Natural malefic" },
      { name: "Jupiter", aspect: "5th aspect", fromHouse: 3, nature: "positive", natureReason: "Natural benefic" },
    ];
    expect(aspectSourceHouseCounts(aspects).get(3)).toBe(2);
  });

  test("houses with no aspects are absent from the map", () => {
    expect(aspectSourceHouseCounts([]).size).toBe(0);
  });
});

describe("aspectsCastFromHouse", () => {
  test("returns empty array when house has no planets", () => {
    const planets: DrishtiSubject[] = [subject("Sun", 1)];
    expect(aspectsCastFromHouse(planets, 2)).toEqual([]);
  });

  test("calculates outgoing aspects for Mars in house 1", () => {
    const planets: DrishtiSubject[] = [subject("Mars", 1)];
    const aspects = aspectsCastFromHouse(planets, 1);
    expect(aspects).toEqual([
      expect.objectContaining({ name: "Mars", aspect: "4th aspect", fromHouse: 1, targetHouse: 4, nature: "negative" }),
      expect.objectContaining({ name: "Mars", aspect: "7th aspect", fromHouse: 1, targetHouse: 7, nature: "negative" }),
      expect.objectContaining({ name: "Mars", aspect: "8th aspect", fromHouse: 1, targetHouse: 8, nature: "negative" }),
    ]);
  });

  test("calculates outgoing aspects for multiple planets in the same house", () => {
    const planets: DrishtiSubject[] = [subject("Sun", 1), subject("Jupiter", 1)];
    const aspects = aspectsCastFromHouse(planets, 1);
    // Sun casts 7th -> house 7
    // Jupiter casts 5th -> 5, 7th -> 7, 9th -> 9
    // Sorted by targetHouse, then name
    expect(aspects.map((a) => `${a.name} ${a.aspect} -> H${a.targetHouse}`)).toEqual([
      "Jupiter 5th aspect -> H5",
      "Jupiter 7th aspect -> H7",
      "Sun 7th aspect -> H7",
      "Jupiter 9th aspect -> H9",
    ]);
  });

  test("calculates wrap-around targets correctly", () => {
    const planets: DrishtiSubject[] = [subject("Saturn", 11)];
    // Saturn from 11: offsets 2, 6, 9 -> 3rd aspect on 1, 7th aspect on 5, 10th aspect on 8
    const aspects = aspectsCastFromHouse(planets, 11);
    expect(aspects.map((a) => `${a.name} ${a.aspect} -> H${a.targetHouse}`)).toEqual([
      "Saturn 3rd aspect -> H1",
      "Saturn 7th aspect -> H5",
      "Saturn 10th aspect -> H8",
    ]);
  });
});

describe("aspectTargetHouseNatures", () => {
  test("groups aspects by target house", () => {
    const aspects: DrishtiAspect[] = [
      { name: "Jupiter", aspect: "5th aspect", fromHouse: 1, targetHouse: 5, nature: "positive", natureReason: "Natural benefic" },
      { name: "Saturn", aspect: "7th aspect", fromHouse: 1, targetHouse: 7, nature: "negative", natureReason: "Natural malefic" },
    ];
    const result = aspectTargetHouseNatures(aspects);
    expect(result.get(5)).toBe("positive");
    expect(result.get(7)).toBe("negative");
  });

  test("returns mixed when multiple aspects hit the same target house with opposing natures", () => {
    const aspects: DrishtiAspect[] = [
      { name: "Jupiter", aspect: "7th aspect", fromHouse: 1, targetHouse: 7, nature: "positive", natureReason: "Natural benefic" },
      { name: "Sun", aspect: "7th aspect", fromHouse: 1, targetHouse: 7, nature: "negative", natureReason: "Natural malefic" },
    ];
    const result = aspectTargetHouseNatures(aspects);
    expect(result.get(7)).toBe("mixed");
  });
});

describe("aspectHousePairCounts", () => {
  test("counts positive and negative aspects separately per house", () => {
    const aspects: DrishtiAspect[] = [
      { name: "Jupiter", aspect: "7th aspect", fromHouse: 1, targetHouse: 7, nature: "positive", natureReason: "Natural benefic" },
      { name: "Venus", aspect: "7th aspect", fromHouse: 1, targetHouse: 7, nature: "positive", natureReason: "Natural benefic" },
      { name: "Saturn", aspect: "7th aspect", fromHouse: 1, targetHouse: 7, nature: "negative", natureReason: "Natural malefic" },
      { name: "Mars", aspect: "4th aspect", fromHouse: 1, targetHouse: 4, nature: "negative", natureReason: "Natural malefic" },
    ];
    const pairs = aspectHousePairCounts(aspects, "outgoing");
    expect(pairs.get(7)).toEqual({ positiveCount: 2, negativeCount: 1 });
    expect(pairs.get(4)).toEqual({ positiveCount: 0, negativeCount: 1 });
  });
});

describe("Functional Classification (Lagna-based Yogakaraka / Dusthana)", () => {
  test("Mars is functional Yogakaraka (positive) for Cancer Lagna (index 3)", () => {
    expect(aspectNature("Mars", [], 3)).toBe("positive");
    expect(aspectNatureReason("Mars", [], 3)).toContain("Yogakaraka");
  });

  test("Saturn is functional Yogakaraka (positive) for Taurus Lagna (index 1) and Libra Lagna (index 6)", () => {
    expect(aspectNature("Saturn", [], 1)).toBe("positive");
    expect(aspectNatureReason("Saturn", [], 1)).toContain("Yogakaraka");
    expect(aspectNature("Saturn", [], 6)).toBe("positive");
    expect(aspectNatureReason("Saturn", [], 6)).toContain("Yogakaraka");
  });

  test("Jupiter is functional malefic / Badhaka for Gemini Lagna (index 2)", () => {
    expect(aspectNature("Jupiter", [], 2)).toBe("negative");
    expect(aspectNatureReason("Jupiter", [], 2)).toContain("Kendradhipati Dosha");
  });

  test("Mercury is functional malefic for Aries Lagna (index 0)", () => {
    expect(aspectNature("Mercury", [], 0)).toBe("negative");
    expect(aspectNatureReason("Mercury", [], 0)).toContain("Dusthana");
  });

  test("planetsAspectingHouse respects ascSignIndex", () => {
    const planets = [
      { name: "Mars", house_number: 4 }, // 4th aspect onto H7
    ];
    // Cancer Lagna (ascSignIndex = 3) -> Mars is Yogakaraka
    const cancerResult = planetsAspectingHouse(planets, 7, 3);
    expect(cancerResult[0].nature).toBe("positive");
    expect(cancerResult[0].natureReason).toContain("Yogakaraka");

    // Aries Lagna (ascSignIndex = 0) -> Mars is Lagna lord (positive)
    const ariesResult = planetsAspectingHouse(planets, 7, 0);
    expect(ariesResult[0].nature).toBe("positive");

    // Gemini Lagna (ascSignIndex = 2) -> Mars rules 6th & 11th (negative)
    const geminiResult = planetsAspectingHouse(planets, 7, 2);
    expect(geminiResult[0].nature).toBe("negative");
  });

  test("Rahu and Ketu adopt the functional nature of their dispositor", () => {
    // Taurus Lagna (ascSignIndex = 1):
    // House 9 is Capricorn (ruled by Saturn -> Yogakaraka positive)
    // House 3 is Cancer (ruled by Moon -> 3rd lord functional malefic negative)
    const subjects = [
      { name: "Rahu", house_number: 9 }, // Dispositor is Saturn
      { name: "Ketu", house_number: 3 }, // Dispositor is Moon
    ];

    expect(aspectNature("Rahu", subjects, 1)).toBe("positive");
    expect(aspectNatureReason("Rahu", subjects, 1)).toContain("Adopts nature of dispositor Saturn");
    expect(aspectNatureReason("Rahu", subjects, 1)).toContain("Yogakaraka");

    expect(aspectNature("Ketu", subjects, 1)).toBe("negative");
    expect(aspectNatureReason("Ketu", subjects, 1)).toContain("Adopts nature of dispositor Moon");

    // Natural fallback when ascSignIndex is omitted
    expect(aspectNature("Rahu", subjects)).toBe("negative");
    expect(aspectNature("Ketu", subjects)).toBe("negative");
  });
});

describe("aspectTargetHouseCounts", () => {
  test("counts aspects per target house", () => {
    const aspects: DrishtiAspect[] = [
      { name: "Jupiter", aspect: "5th aspect", fromHouse: 1, targetHouse: 5, nature: "positive", natureReason: "Natural benefic" },
      { name: "Jupiter", aspect: "7th aspect", fromHouse: 1, targetHouse: 7, nature: "positive", natureReason: "Natural benefic" },
      { name: "Sun", aspect: "7th aspect", fromHouse: 1, targetHouse: 7, nature: "negative", natureReason: "Natural malefic" },
    ];
    const result = aspectTargetHouseCounts(aspects);
    expect(result.get(5)).toBe(1);
    expect(result.get(7)).toBe(2);
  });
});

