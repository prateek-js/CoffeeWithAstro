import {
  CYCLES,
  NAKSHATRAS,
  TARA_DEFINITIONS,
  buildNavataraMatrix,
  buildRecommendations,
  computeTara,
  describeEnergyRating,
  evaluateNavataraRisks,
  nakshatraById,
  nakshatraIdFromIndex,
  nakshatraIdsForLord,
  ordinal,
  taraOfLord,
} from "@/lib/navatara";

const PUSHYA = 8;
const id = (name: string) => NAKSHATRAS.find((n) => n.name === name)!.id;

/** A nakshatra id whose Tara (relative to Pushya) is `tara`, in cycle 1. */
const starForTara = (tara: number) => ((PUSHYA - 1 + tara - 1) % 27) + 1;

describe("constants", () => {
  it("has 27 sequential nakshatras and 9 tara definitions", () => {
    expect(NAKSHATRAS).toHaveLength(27);
    NAKSHATRAS.forEach((n, i) => expect(n.id).toBe(i + 1));
    expect(Object.keys(TARA_DEFINITIONS)).toHaveLength(9);
    expect(CYCLES.map((c) => c.cycle)).toEqual([1, 2, 3]);
  });

  it("gives every Vimshottari lord exactly three nakshatras, 9 apart", () => {
    for (const lord of ["Ketu", "Venus", "Sun", "Moon", "Mars", "Rahu", "Jupiter", "Saturn", "Mercury"]) {
      const ids = nakshatraIdsForLord(lord);
      expect(ids).toHaveLength(3);
      expect(ids[1] - ids[0]).toBe(9);
      expect(ids[2] - ids[1]).toBe(9);
    }
  });
});

describe("nakshatra helpers", () => {
  it("converts the backend's 0-based index to a 1-based id", () => {
    expect(nakshatraIdFromIndex(0)).toBe(1);
    expect(nakshatraIdFromIndex(26)).toBe(27);
  });

  it.each([-1, 27, 1.5, NaN])("rejects nakshatra index %p", (bad) => {
    expect(() => nakshatraIdFromIndex(bad)).toThrow(RangeError);
  });

  it("looks a nakshatra up by id and rejects bad ids", () => {
    expect(nakshatraById(8).name).toBe("Pushya");
    expect(() => nakshatraById(0)).toThrow(RangeError);
    expect(() => nakshatraById(28)).toThrow(RangeError);
  });

  it("formats ordinals, including the 11th-13th exceptions", () => {
    expect([1, 2, 3, 4, 7, 9].map(ordinal)).toEqual(["1st", "2nd", "3rd", "4th", "7th", "9th"]);
    expect([11, 12, 13, 21, 22, 23].map(ordinal)).toEqual(["11th", "12th", "13th", "21st", "22nd", "23rd"]);
  });
});

describe("computeTara (acceptance criteria: Pushya natal Moon)", () => {
  const taraOf = (name: string) => computeTara(PUSHYA, id(name)).taraIndex;

  it("maps Pushya, Anuradha, Uttara Bhadrapada to Tara 1 (Janma)", () => {
    for (const n of ["Pushya", "Anuradha", "Uttara Bhadrapada"]) expect(taraOf(n)).toBe(1);
  });

  it("maps Ashlesha, Jyeshtha, Revati to Tara 2 (Sampat)", () => {
    for (const n of ["Ashlesha", "Jyeshtha", "Revati"]) expect(taraOf(n)).toBe(2);
  });

  it("maps Magha, Mula, Ashwini to Tara 3 (Vipat)", () => {
    for (const n of ["Magha", "Mula", "Ashwini"]) expect(taraOf(n)).toBe(3);
  });

  it("maps Chitra, Dhanishtha, Mrigashira to Tara 7 (Naidhana)", () => {
    for (const n of ["Chitra", "Dhanishtha", "Mrigashira"]) expect(taraOf(n)).toBe(7);
  });

  it("computes distance, cycle and names", () => {
    expect(computeTara(PUSHYA, PUSHYA)).toMatchObject({
      distance: 1,
      taraIndex: 1,
      taraName: "Janma",
      cycle: 1,
      cycleName: "Janma Paryaya",
    });
    expect(computeTara(PUSHYA, id("Anuradha"))).toMatchObject({ distance: 10, cycle: 2, cycleName: "Karma Paryaya" });
    expect(computeTara(PUSHYA, id("Uttara Bhadrapada"))).toMatchObject({
      distance: 19,
      cycle: 3,
      cycleName: "Samhara/Adhana Paryaya",
    });
    // Wrap-around: the star just before the natal one is distance 27 (Tara 9, cycle 3).
    expect(computeTara(PUSHYA, 7)).toMatchObject({ distance: 27, taraIndex: 9, cycle: 3 });
  });

  it("rejects out-of-range ids", () => {
    expect(() => computeTara(0, 5)).toThrow(RangeError);
    expect(() => computeTara(5, 28)).toThrow(RangeError);
    expect(() => computeTara(5, 2.5)).toThrow(RangeError);
  });
});

describe("taraOfLord", () => {
  it("gives Mars Tara 7 for a Pushya Moon", () => {
    expect(taraOfLord(PUSHYA, "Mars")).toMatchObject({ taraIndex: 7, taraName: "Naidhana" });
  });

  it("gives the same Tara for all three stars a lord rules", () => {
    for (const natal of [1, 8, 14, 20, 27]) {
      for (const lord of ["Ketu", "Saturn", "Moon", "Mercury"]) {
        const taras = nakshatraIdsForLord(lord).map((n) => computeTara(natal, n).taraIndex);
        expect(new Set(taras).size).toBe(1);
      }
    }
  });

  it("returns null for a body that rules no nakshatra", () => {
    expect(taraOfLord(PUSHYA, "Uranus")).toBeNull();
  });
});

describe("buildNavataraMatrix", () => {
  it("builds 9 rows x 3 cycles with the right stars for a Pushya Moon", () => {
    const matrix = buildNavataraMatrix(PUSHYA);
    expect(matrix).toHaveLength(9);
    expect(matrix[0].taraIndex).toBe(1);
    expect(matrix[0].definition.name).toBe("Janma");
    expect(matrix[0].cells.map((c) => c.nakshatraName)).toEqual(["Pushya", "Anuradha", "Uttara Bhadrapada"]);
    expect(matrix[1].cells.map((c) => c.nakshatraName)).toEqual(["Ashlesha", "Jyeshtha", "Revati"]);
    expect(matrix[2].cells.map((c) => c.nakshatraName)).toEqual(["Magha", "Mula", "Ashwini"]);
    expect(matrix[6].cells.map((c) => c.nakshatraName)).toEqual(["Chitra", "Dhanishtha", "Mrigashira"]);
    expect(matrix[0].cells.map((c) => c.cycle)).toEqual([1, 2, 3]);
    expect(matrix[0].cells[0].nakshatraLord).toBe("Saturn");
  });

  it("covers all 27 nakshatras exactly once", () => {
    const ids = buildNavataraMatrix(19).flatMap((r) => r.cells.map((c) => c.nakshatraId));
    expect(new Set(ids).size).toBe(27);
  });

  it("agrees with computeTara for every cell", () => {
    for (const row of buildNavataraMatrix(23)) {
      for (const cell of row.cells) {
        const t = computeTara(23, cell.nakshatraId);
        expect(t.taraIndex).toBe(row.taraIndex);
        expect(t.cycle).toBe(cell.cycle);
      }
    }
  });

  it("has no placements without dasha or transits", () => {
    const matrix = buildNavataraMatrix(PUSHYA, { dasha: null, transits: null });
    expect(matrix.flatMap((r) => r.cells).every((c) => c.placements.length === 0)).toBe(true);
    expect(buildNavataraMatrix(PUSHYA, { dasha: undefined, transits: undefined })[0].cells[0].placements).toEqual([]);
  });

  it("chips transits onto their nakshatra and Dasha lords onto every star they rule", () => {
    const matrix = buildNavataraMatrix(PUSHYA, {
      dasha: { mahadashaLord: "Mars", antardashaLord: "Venus" },
      transits: [
        { planet: "Saturn", nakshatraId: id("Chitra") },
        { planet: "Moon", nakshatraId: id("Chitra") },
      ],
    });
    const naidhana = matrix[6];
    expect(naidhana.cells.map((c) => c.placements.map((p) => p.label))).toEqual([
      ["MD: Mars", "Saturn", "Moon"],
      ["MD: Mars"],
      ["MD: Mars"],
    ]);
    expect(naidhana.cells[0].placements.map((p) => p.kind)).toEqual(["mahadasha", "transit", "transit"]);
    // Venus rules Bharani(2), Purva Phalguni(11), Purva Ashadha(20) -> Tara 4 for Pushya.
    expect(matrix[3].cells.map((c) => c.placements.map((p) => p.label))).toEqual([["AD: Venus"], ["AD: Venus"], ["AD: Venus"]]);
    expect(matrix[3].cells[0].placements[0].kind).toBe("antardasha");
  });

  it("rejects an invalid natal id", () => {
    expect(() => buildNavataraMatrix(0)).toThrow(RangeError);
  });
});

describe("evaluateNavataraRisks", () => {
  const chart = { natalMoonNakshatraId: PUSHYA };
  const at = (planet: string, tara: number) => ({ planet, nakshatraId: starForTara(tara) });
  // Lords that sit in a given Tara for a Pushya Moon.
  const dasha = (md: string, ad: string) => ({ mahadashaLord: md, antardashaLord: ad });

  describe("graceful degradation", () => {
    it("returns an empty SAFE report with no dasha or transits", () => {
      const report = evaluateNavataraRisks(chart);
      expect(report).toEqual({ overallRiskLevel: "SAFE", warnings: [], favorableHighlights: [], cautions: [] });
      expect(evaluateNavataraRisks(chart, null, null).overallRiskLevel).toBe("SAFE");
      expect(evaluateNavataraRisks(chart, undefined, []).overallRiskLevel).toBe("SAFE");
    });

    it("ignores Dasha lords that rule no nakshatra", () => {
      expect(evaluateNavataraRisks(chart, dasha("Uranus", "Pluto")).warnings).toEqual([]);
    });

    it("still evaluates transits when the Dasha is missing, and vice versa", () => {
      expect(evaluateNavataraRisks(chart, null, [at("Saturn", 7)]).overallRiskLevel).toBe("CRITICAL");
      expect(evaluateNavataraRisks(chart, dasha("Mars", "Mars"), null).overallRiskLevel).toBe("CRITICAL");
    });

    it("throws on an invalid natal Moon id", () => {
      expect(() => evaluateNavataraRisks({ natalMoonNakshatraId: 99 })).toThrow(RangeError);
    });
  });

  describe("Dasha rules", () => {
    it("flags a Mars Dasha as CRITICAL Naidhana for a Pushya Moon (acceptance criterion)", () => {
      const report = evaluateNavataraRisks(chart, dasha("Mars", "Jupiter"));
      expect(report.overallRiskLevel).toBe("CRITICAL");
      expect(report.warnings[0]).toMatchObject({
        planetOrDasha: "Mahadasha: Mars",
        source: "DASHA",
        severity: "CRITICAL",
        taraIndex: 7,
        taraName: "Naidhana",
        category: "Naidhana",
      });
      expect(report.warnings[0].headline).toContain("Mars");
      expect(report.warnings[0].detailedMessage).toContain("Mrigashira, Chitra, Dhanishtha");
      expect(report.warnings[0].doAndDont.avoid.length).toBeGreaterThan(0);
      expect(report.warnings[0].doAndDont.recommended.length).toBeGreaterThan(0);
    });

    it("flags an Antardasha lord in Tara 7 as CRITICAL", () => {
      const report = evaluateNavataraRisks(chart, dasha("Jupiter", "Mars"));
      const w = report.warnings.find((x) => x.planetOrDasha === "Antardasha: Mars");
      expect(w).toMatchObject({ severity: "CRITICAL", category: "Naidhana" });
    });

    it("reports an MD lord that is also the AD lord once", () => {
      const report = evaluateNavataraRisks(chart, dasha("Mars", "Mars"));
      expect(report.warnings).toHaveLength(1);
      expect(report.warnings[0].planetOrDasha).toBe("Mahadasha & Antardasha: Mars");
      expect(report.warnings[0].headline).toContain("Mahadasha and Antardasha");
    });

    it("flags Dasha lords in Tara 3 and 5 as HIGH", () => {
      // For a Pushya Moon: Ketu (Ashwini/Magha/Mula) is Tara 3, Sun (Krittika/U.Phalguni/U.Ashadha) is Tara 5.
      const report = evaluateNavataraRisks(chart, dasha("Ketu", "Sun"));
      expect(report.overallRiskLevel).toBe("HIGH_ALERT");
      expect(report.warnings.map((w) => [w.category, w.severity])).toEqual([
        ["Vipat", "HIGH"],
        ["Pratyak", "HIGH"],
      ]);
    });

    it("highlights Dasha lords in benefic Taras, with Tara 6/9 as peak", () => {
      // For a Pushya Moon: Mercury is Tara 2, Jupiter is Tara 9 (peak).
      const report = evaluateNavataraRisks(chart, dasha("Mercury", "Jupiter"));
      expect(report.favorableHighlights.map((h) => [h.planetOrDasha, h.taraIndex, h.isPeak])).toEqual([
        ["Antardasha: Jupiter", 9, true],
        ["Mahadasha: Mercury", 2, false],
      ]);
      for (const h of report.favorableHighlights) {
        expect(h.source).toBe("DASHA");
        expect(h.headline).toContain("rules your");
      }
    });
  });

  describe("transit rules", () => {
    it.each(["Saturn", "Rahu", "Ketu", "Mars"])("flags %s in Tara 7 as CRITICAL", (planet) => {
      const report = evaluateNavataraRisks(chart, null, [at(planet, 7)]);
      expect(report.overallRiskLevel).toBe("CRITICAL");
      expect(report.warnings[0]).toMatchObject({ planetOrDasha: planet, source: "TRANSIT", category: "Naidhana" });
      expect(report.warnings[0].headline).toBe(`Transit Alert: ${planet} is active in your 7th Tara (Naidhana)`);
      expect(report.warnings[0].detailedMessage).toContain("Postpone major contract signings");
    });

    it.each([
      ["Saturn", 3, "Vipat"],
      ["Mars", 5, "Pratyak"],
      ["Rahu", 3, "Vipat"],
      ["Ketu", 5, "Pratyak"],
    ])("flags %s in Tara %i as HIGH", (planet, tara, category) => {
      const report = evaluateNavataraRisks(chart, null, [at(planet, tara)]);
      expect(report.overallRiskLevel).toBe("HIGH_ALERT");
      expect(report.warnings[0]).toMatchObject({ severity: "HIGH", category });
      expect(report.warnings[0].detailedMessage).toContain(TARA_DEFINITIONS[tara].actionAdvice);
    });

    it("does not warn for Sun, Mercury, Jupiter or Venus in malefic Taras", () => {
      const transits = ["Sun", "Mercury", "Jupiter", "Venus"].flatMap((p) => [at(p, 3), at(p, 5), at(p, 7)]);
      expect(evaluateNavataraRisks(chart, null, transits).warnings).toEqual([]);
    });

    it("does not warn for slow malefics in Tara 1 or benefic Taras", () => {
      const report = evaluateNavataraRisks(chart, null, [at("Saturn", 1), at("Mars", 2), at("Rahu", 6)]);
      expect(report.warnings).toEqual([]);
      expect(report.favorableHighlights).toEqual([]);
      expect(report.cautions).toEqual([]);
      expect(report.overallRiskLevel).toBe("SAFE");
    });
  });

  describe("transiting Moon", () => {
    it.each([3, 5])("flags the Moon in Tara %i as HIGH", (tara) => {
      const report = evaluateNavataraRisks(chart, null, [at("Moon", tara)]);
      expect(report.overallRiskLevel).toBe("HIGH_ALERT");
      expect(report.warnings[0].headline).toContain("Daily Moon Alert");
      expect(report.warnings[0].detailedMessage).toContain("short-lived");
    });

    it("escalates the Moon in Tara 7 to CRITICAL when the Dasha is in Tara 3 or 5", () => {
      for (const lord of ["Ketu", "Sun"]) {
        const report = evaluateNavataraRisks(chart, dasha("Jupiter", lord), [at("Moon", 7)]);
        const moon = report.warnings.find((w) => w.planetOrDasha === "Moon")!;
        expect(moon.severity).toBe("CRITICAL");
        expect(moon.detailedMessage).toContain("compounds it");
      }
    });

    it("treats the Moon alone in Tara 7 as HIGH (spec gap)", () => {
      const report = evaluateNavataraRisks(chart, dasha("Mercury", "Mercury"), [at("Moon", 7)]);
      expect(report.warnings).toHaveLength(1);
      expect(report.warnings[0]).toMatchObject({ planetOrDasha: "Moon", severity: "HIGH", category: "Naidhana" });
      expect(report.warnings[0].detailedMessage).not.toContain("compounds it");
      expect(report.overallRiskLevel).toBe("HIGH_ALERT");
    });

    it("highlights the Moon in a benefic Tara", () => {
      const report = evaluateNavataraRisks(chart, null, [at("Moon", 2)]);
      expect(report.favorableHighlights).toHaveLength(1);
      expect(report.favorableHighlights[0]).toMatchObject({ planetOrDasha: "Moon", source: "TRANSIT", taraIndex: 2, isPeak: false });
      expect(report.favorableHighlights[0].headline).toContain("Sampat");
      expect(report.favorableHighlights[0].detailedMessage).toContain("Moon is in");
    });
  });

  describe("favorable highlights", () => {
    it("highlights Jupiter and Venus in benefic Taras and sorts peak Taras first", () => {
      const report = evaluateNavataraRisks(chart, null, [at("Venus", 4), at("Jupiter", 9), at("Moon", 6), at("Saturn", 8)]);
      expect(report.favorableHighlights.map((h) => [h.planetOrDasha, h.isPeak])).toEqual([
        ["Jupiter", true],
        ["Moon", true],
        ["Venus", false],
      ]);
    });

    it("does not highlight Sun, Mercury or malefics even in benefic Taras", () => {
      const report = evaluateNavataraRisks(chart, null, [at("Sun", 2), at("Mercury", 6), at("Saturn", 9)]);
      expect(report.favorableHighlights).toEqual([]);
    });

    it("reports both warnings and highlights together, critical first", () => {
      const report = evaluateNavataraRisks(chart, dasha("Ketu", "Mercury"), [at("Saturn", 7), at("Jupiter", 6)]);
      expect(report.warnings.map((w) => w.severity)).toEqual(["CRITICAL", "HIGH"]);
      expect(report.warnings[0].planetOrDasha).toBe("Saturn");
      expect(report.favorableHighlights.length).toBeGreaterThan(0);
      expect(report.overallRiskLevel).toBe("CRITICAL");
    });
  });

  describe("cautions (Tara 1)", () => {
    it("sets CAUTION when the Moon transits Tara 1 and nothing worse is active", () => {
      const report = evaluateNavataraRisks(chart, null, [at("Moon", 1)]);
      expect(report.overallRiskLevel).toBe("CAUTION");
      expect(report.cautions).toHaveLength(1);
      expect(report.cautions[0].headline).toContain("The transiting Moon is in your 1st Tara (Janma)");
    });

    it("sets CAUTION when a Dasha lord rules Tara 1", () => {
      // Saturn rules Pushya itself -> Tara 1 for a Pushya Moon.
      const report = evaluateNavataraRisks(chart, dasha("Saturn", "Saturn"));
      expect(report.overallRiskLevel).toBe("CAUTION");
      expect(report.cautions[0]).toMatchObject({ source: "DASHA", taraIndex: 1 });
      expect(report.cautions[0].headline).toContain("Saturn (Mahadasha and Antardasha) rules your 1st Tara (Janma)");
    });

    it("lets warnings outrank a caution", () => {
      const report = evaluateNavataraRisks(chart, null, [at("Moon", 1), at("Saturn", 3)]);
      expect(report.overallRiskLevel).toBe("HIGH_ALERT");
      expect(report.cautions).toHaveLength(1);
    });
  });

  describe("timing windows", () => {
    const chart = { natalMoonNakshatraId: PUSHYA };

    it("gives a merged Mahadasha & Antardasha warning both windows", () => {
      // Mars rules Tara 7 for a Pushya Moon.
      const report = evaluateNavataraRisks(chart, {
        mahadashaLord: "Mars",
        antardashaLord: "Mars",
        mahadashaDateRange: "Jan 1, 2020 – Jan 1, 2027",
        mahadashaRemainingText: "changes in 3 mos",
        antardashaDateRange: "Jan 1, 2020 – Jan 1, 2022",
        antardashaRemainingText: "ends on Jan 1, 2022",
      });

      expect(report.warnings).toHaveLength(1);
      expect(report.warnings[0].windows).toEqual([
        { label: "Mahadasha", range: "Jan 1, 2020 – Jan 1, 2027", remaining: "changes in 3 mos" },
        { label: "Antardasha", range: "Jan 1, 2020 – Jan 1, 2022", remaining: "ends on Jan 1, 2022" },
      ]);
    });

    it("falls back to the Mahadasha year range when no full date range is known", () => {
      const report = evaluateNavataraRisks(chart, {
        mahadashaLord: "Mars",
        antardashaLord: "Mercury",
        mahadashaYearRange: "2020–2027",
      });

      expect(report.warnings[0].windows).toEqual([{ label: "Mahadasha", range: "2020–2027" }]);
      // Mercury (Tara 2) has no Antardasha range to show.
      expect(report.favorableHighlights[0].windows).toEqual([]);
    });

    it("attaches the transit's date span to transit warnings, highlights and cautions", () => {
      const report = evaluateNavataraRisks(chart, null, [
        // Saturn in Chitra: Tara 7. Jupiter in Ashlesha: Tara 2. Moon in Pushya: Tara 1.
        { planet: "Saturn", nakshatraId: id("Chitra"), dateRange: "Oct 1 – Oct 20, 2026", durationRemainingText: "leaves in 12 days" },
        { planet: "Jupiter", nakshatraId: id("Ashlesha"), dateRange: "Sep 1, 2026 – Jan 4, 2027", durationRemainingText: "leaves in 3 mos" },
        { planet: "Moon", nakshatraId: PUSHYA, dateRange: "Oct 5 – Oct 6, 2026", durationRemainingText: "leaves in 9 hrs" },
      ]);

      expect(report.warnings[0].windows).toEqual([
        { label: "Transit", range: "Oct 1 – Oct 20, 2026", remaining: "leaves in 12 days" },
      ]);
      expect(report.favorableHighlights[0].windows).toEqual([
        { label: "Transit", range: "Sep 1, 2026 – Jan 4, 2027", remaining: "leaves in 3 mos" },
      ]);
      expect(report.cautions[0].windows).toEqual([
        { label: "Transit", range: "Oct 5 – Oct 6, 2026", remaining: "leaves in 9 hrs" },
      ]);
    });

    it("has no windows when the inputs carry no timing", () => {
      const report = evaluateNavataraRisks(
        chart,
        { mahadashaLord: "Mars", antardashaLord: "Mercury" },
        [{ planet: "Saturn", nakshatraId: id("Chitra") }],
      );

      for (const warning of report.warnings) expect(warning.windows).toEqual([]);
      for (const highlight of report.favorableHighlights) expect(highlight.windows).toEqual([]);
    });
  });
});

describe("describeEnergyRating", () => {
  it("describes a favorable Tara like the spec's example", () => {
    const rating = describeEnergyRating(computeTara(PUSHYA, id("Ashlesha")));
    expect(rating.summary).toBe("Sampat - 2nd Tara (Cycle 1): Favorable for Wealth & Prosperity");
    expect(rating).toMatchObject({ taraIndex: 2, taraName: "Sampat", cycle: 1, severityLevel: "SAFE" });
  });

  it("describes Janma as go-gently and malefic Taras as unfavorable", () => {
    expect(describeEnergyRating(computeTara(PUSHYA, PUSHYA)).summary).toBe(
      "Janma - 1st Tara (Cycle 1): Go gently - Self & Foundations",
    );
    expect(describeEnergyRating(computeTara(PUSHYA, id("Magha"))).summary).toBe(
      "Vipat - 3rd Tara (Cycle 1): Unfavorable - Danger & Misfortune",
    );
    expect(describeEnergyRating(computeTara(PUSHYA, id("Chitra"))).severityLevel).toBe("CRITICAL");
  });
});

describe("buildRecommendations", () => {
  it("is empty for an empty report", () => {
    expect(buildRecommendations(evaluateNavataraRisks({ natalMoonNakshatraId: PUSHYA }))).toEqual({ goAhead: [], holdOff: [] });
  });

  it("collects benefic-Tara advice and de-duplicated avoid lists", () => {
    const report = evaluateNavataraRisks({ natalMoonNakshatraId: PUSHYA }, { mahadashaLord: "Ketu", antardashaLord: "Sun" }, [
      { planet: "Jupiter", nakshatraId: starForTara(6) },
      { planet: "Venus", nakshatraId: starForTara(6) },
      { planet: "Saturn", nakshatraId: starForTara(3) },
    ]);
    const { goAhead, holdOff } = buildRecommendations(report);
    expect(goAhead).toEqual([TARA_DEFINITIONS[6].actionAdvice]);
    expect(holdOff).toContain("Launching new initiatives");
    expect(holdOff).toContain("Escalating conflicts or disputes");
    expect(new Set(holdOff).size).toBe(holdOff.length);
  });
});
