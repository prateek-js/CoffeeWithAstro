import {
  arudhaPadasFromChart,
  calculateAllPadas,
  calculatePada,
  lordPlacementsFromChart,
  padaName,
  signLord,
  type ArudhaInput,
} from "@/lib/arudha";

/** Aries Lagna, lords placed as in the feature brief. */
const BRIEF_INPUT: ArudhaInput = {
  lagnaSign: "Aries",
  lordPlacements: [
    [1, "Mars", 4], [2, "Venus", 2], [3, "Mercury", 8], [4, "Moon", 10], [5, "Sun", 5], [6, "Mercury", 12],
    [7, "Venus", 9], [8, "Mars", 11], [9, "Jupiter", 1], [10, "Saturn", 3], [11, "Saturn", 7], [12, "Jupiter", 6],
  ].map(([house, lord, lordPlacedInHouse]) => ({
    house: house as number,
    lord: lord as string,
    lordPlacedInHouse: lordPlacedInHouse as number,
  })),
};

describe("calculatePada", () => {
  it("lands directly when the count is not on the house or its 7th", () => {
    // 3rd house, lord in the 8th: 6 houses from 3 to 8, then 6 more from 8 = house 1.
    expect(calculatePada(3, 8)).toEqual({ rawHouse: 1, calculatedHouse: 1, exceptionApplied: "None" });
  });

  it("moves a pada that falls on its own house to the 10th from it", () => {
    // Lord in its own house: count 1, lands on the house itself.
    expect(calculatePada(2, 2)).toEqual({
      rawHouse: 2,
      calculatedHouse: 11,
      exceptionApplied: "Source House Rule",
    });
    // Lord in the 7th: 7 + 7 wraps back to the house.
    expect(calculatePada(12, 6)).toMatchObject({ rawHouse: 12, calculatedHouse: 9 });
  });

  it("moves a pada that falls on the 7th from the house to the 4th from the house", () => {
    // Lord in the 4th: 4 houses to the lord, 4 more = the 7th from the house.
    expect(calculatePada(1, 4)).toEqual({
      rawHouse: 7,
      calculatedHouse: 4,
      exceptionApplied: "Opposite House Rule",
    });
    expect(calculatePada(8, 11)).toEqual({
      rawHouse: 2,
      calculatedHouse: 11,
      exceptionApplied: "Opposite House Rule",
    });
  });

  it("wraps past the 12th house", () => {
    // 10th lord in the 7th: 10 houses from 10 round to 7, 10 more from 7 land on house 4.
    expect(calculatePada(10, 7)).toMatchObject({ rawHouse: 4 });
  });

  it("never lands on the house itself or its 7th, for all 144 combinations", () => {
    for (let house = 1; house <= 12; house += 1) {
      for (let lordHouse = 1; lordHouse <= 12; lordHouse += 1) {
        const { calculatedHouse } = calculatePada(house, lordHouse);
        expect(calculatedHouse).toBeGreaterThanOrEqual(1);
        expect(calculatedHouse).toBeLessThanOrEqual(12);
        expect(calculatedHouse).not.toBe(house);
        expect(calculatedHouse).not.toBe(((house + 5) % 12) + 1);
      }
    }
  });

  it("rejects houses outside 1-12", () => {
    expect(() => calculatePada(0, 4)).toThrow(RangeError);
    expect(() => calculatePada(1, 13)).toThrow(RangeError);
    expect(() => calculatePada(1.5, 4)).toThrow(RangeError);
  });
});

describe("calculateAllPadas", () => {
  const { padas } = calculateAllPadas(BRIEF_INPUT);

  it("returns A1 to A12 in order, named like the brief", () => {
    expect(padas.map((p) => p.padaName)).toEqual([
      "A1 (AL)", "A2", "A3", "A4", "A5", "A6", "A7", "A8", "A9", "A10", "A11", "A12 (UL)",
    ]);
    expect(padas[0].title).toBe("Arudha Lagna");
    expect(padas[1].title).toBe("Dhana Pada");
    expect(padas[6].title).toBe("Dara Pada");
    expect(padas[11].title).toBe("Upapada Lagna");
  });

  it("matches the hand-worked houses for the brief's input", () => {
    expect(padas.map((p) => p.calculatedHouse)).toEqual([4, 11, 1, 1, 2, 3, 11, 11, 5, 8, 3, 9]);
    expect(padas.map((p) => p.exceptionApplied)).toEqual([
      "Opposite House Rule", "Source House Rule", "None", "Source House Rule", "Source House Rule",
      "Source House Rule", "None", "Opposite House Rule", "None", "None", "None", "Source House Rule",
    ]);
  });

  // The brief's sample output lists A1 as house 7 and A12 as house 12, both "None". By the brief's own
  // rules A1 (raw 7 = the 7th from the Lagna) and A12 (raw 12 = its own house) both trigger an exception.
  // A2 (house 11, Source House Rule) is the sample row that agrees with the rules.
  it("follows the stated rules for the rows where the brief's sample differs (A1, A12)", () => {
    expect(padas[0]).toMatchObject({ lordIn: 4, rawHouse: 7, calculatedHouse: 4 });
    expect(padas[11]).toMatchObject({ lordIn: 6, rawHouse: 12, calculatedHouse: 9 });
    expect(padas[1]).toMatchObject({ lordIn: 2, calculatedHouse: 11, exceptionApplied: "Source House Rule" });
  });

  it("names the sign each pada falls in, counted from the Lagna sign", () => {
    expect(padas[0].calculatedSign).toBe("Cancer"); // house 4 from Aries
    const fromLeo = calculateAllPadas({ ...BRIEF_INPUT, lagnaSign: "Leo" }).padas;
    expect(fromLeo[0].calculatedSign).toBe("Scorpio"); // house 4 from Leo
    expect(fromLeo[1].calculatedSign).toBe("Gemini"); // house 11 from Leo
  });

  it("accepts placements in any order", () => {
    const shuffled = { ...BRIEF_INPUT, lordPlacements: [...BRIEF_INPUT.lordPlacements].reverse() };
    expect(calculateAllPadas(shuffled)).toEqual({ padas });
  });

  it("rejects missing, duplicate and invalid input", () => {
    expect(() =>
      calculateAllPadas({ ...BRIEF_INPUT, lordPlacements: BRIEF_INPUT.lordPlacements.slice(1) }),
    ).toThrow(/Missing lord placement for house 1/);
    expect(() =>
      calculateAllPadas({
        ...BRIEF_INPUT,
        lordPlacements: [...BRIEF_INPUT.lordPlacements, BRIEF_INPUT.lordPlacements[0]],
      }),
    ).toThrow(/Duplicate/);
    expect(() => calculateAllPadas({ ...BRIEF_INPUT, lagnaSign: "Aryes" })).toThrow(/Unknown lagnaSign/);
    expect(() =>
      calculateAllPadas({
        ...BRIEF_INPUT,
        lordPlacements: [{ house: 1, lord: "Mars", lordPlacedInHouse: 13 }, ...BRIEF_INPUT.lordPlacements.slice(1)],
      }),
    ).toThrow(RangeError);
  });
});

describe("padaName", () => {
  it("tags only A1 and A12", () => {
    expect(padaName(1)).toBe("A1 (AL)");
    expect(padaName(7)).toBe("A7");
    expect(padaName(12)).toBe("A12 (UL)");
  });
});

const p = (name: string, sign_index: number, degree_in_sign = 10) => ({ name, sign_index, degree_in_sign });

/** Aries Lagna chart that reproduces the brief's lord placements (Ketu/Rahu parked out of the way). */
const ARIES_CHART = [
  p("Mars", 3), p("Venus", 1), p("Mercury", 7), p("Moon", 9), p("Sun", 4),
  p("Jupiter", 0), p("Saturn", 2), p("Rahu", 5), p("Ketu", 11),
];

describe("signLord / lordPlacementsFromChart", () => {
  it("gives the single lord of the signs with one ruler", () => {
    expect(signLord(0, ARIES_CHART)).toBe("Mars");
    expect(signLord(3, ARIES_CHART)).toBe("Moon");
  });

  it("prefers the node lord only when it is placed in the sign (Scorpio/Aquarius)", () => {
    // Scorpio: Mars in Cancer (3), Ketu in Scorpio (7): Ketu is in the sign, so it wins.
    expect(signLord(7, [p("Mars", 3), p("Ketu", 7)])).toBe("Ketu");
    // Aquarius: Saturn in Aquarius (10) beats Rahu elsewhere.
    expect(signLord(10, [p("Saturn", 10), p("Rahu", 2)])).toBe("Saturn");
  });

  it("falls back to more conjunctions, then the higher degree", () => {
    const crowded = [p("Mars", 3), p("Ketu", 5), p("Sun", 5), p("Moon", 5)];
    expect(signLord(7, crowded)).toBe("Ketu"); // two companions vs none
    expect(signLord(7, [p("Mars", 3, 12), p("Ketu", 5, 20)])).toBe("Ketu"); // tie, higher degree
    expect(signLord(7, [p("Mars", 3, 25), p("Ketu", 5, 20)])).toBe("Mars");
  });

  it("counts each lord's whole-sign house from the Lagna", () => {
    // Taurus Lagna (1): the Venus-ruled 1st house, Venus in Gemini (2) = house 2.
    const placements = lordPlacementsFromChart(1, [
      p("Venus", 2), p("Mercury", 5), p("Moon", 0), p("Sun", 1), p("Mars", 9),
      p("Jupiter", 7), p("Saturn", 4), p("Rahu", 6), p("Ketu", 0),
    ]);
    expect(placements[0]).toEqual({ house: 1, lord: "Venus", lordPlacedInHouse: 2 });
    expect(placements[1]).toMatchObject({ house: 2, lord: "Mercury", lordPlacedInHouse: 5 });
    expect(placements[11]).toMatchObject({ house: 12, lord: "Mars", lordPlacedInHouse: 9 });
  });

  it("works out the padas end to end from planet signs", () => {
    const { padas } = arudhaPadasFromChart(0, ARIES_CHART);
    // Mars (Aries lord) sits in Cancer = house 4; Venus (Taurus lord) in Taurus = house 2.
    expect(padas[0]).toMatchObject({ lord: "Mars", lordIn: 4, calculatedHouse: 4 });
    expect(padas[1]).toMatchObject({ lord: "Venus", lordIn: 2, calculatedHouse: 11 });
  });

  it("ignores the Ascendant and outer planets, and errors when a lord has no position", () => {
    const withExtras = [...ARIES_CHART, p("Ascendant", 0), p("Uranus", 3)];
    expect(lordPlacementsFromChart(0, withExtras)).toHaveLength(12);
    expect(() => lordPlacementsFromChart(0, ARIES_CHART.filter((x) => x.name !== "Saturn"))).toThrow(
      /Capricorn/,
    );
  });
});
