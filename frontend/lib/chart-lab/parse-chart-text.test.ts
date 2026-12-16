/**
 * Chart Lab plain-text chart parser (`parse-chart-text.ts`).
 *
 * These tests are the binding contract from the Task 4 brief: the nine
 * scenarios (ascendant + houses + Rahu/Ketu mirror, shared places with a
 * trailing retrograde, Sanskrit names and free word order, degrees and
 * nakshatra+pada, "fill the rest", house placements without an ascendant,
 * conflicts, unrecognised input with empty/overlong guards, clause
 * separators) plus the brief's variants (Sanskrit/word-order/case,
 * retrograde forms, source fragments, the 500-character boundary,
 * conflicting ascendants).
 *
 * The parser is pure: no network, no randomness, no Date.
 */

import {
  MAX_CHART_TEXT_LENGTH,
  parseChartText,
  type ParseResult,
  type PlanetName,
} from "./parse-chart-text";

const ASC_MESSAGE = "Tell me the ascendant (for example 'Aries ascendant')";

/** The single placement for a planet — the parser never returns duplicates for one planet. */
function placed(result: ParseResult, planet: PlanetName) {
  const matches = result.placements.filter((p) => p.planet === planet);
  expect(matches).toHaveLength(1);
  return matches[0];
}

describe("parseChartText — brief scenarios", () => {
  it("1. parses ascendant, whole-sign houses and mirrors Rahu to Ketu", () => {
    const r = parseChartText("Aries ascendant, Moon in 2nd house, Rahu in 4th house");
    expect(r.ascendantSignIndex).toBe(0);
    expect(placed(r, "Moon")).toMatchObject({ signIndex: 1, house: 2 });
    expect(placed(r, "Rahu")).toMatchObject({ signIndex: 3, house: 4 });
    // Ketu is always 180° from Rahu: Cancer -> Capricorn.
    expect(placed(r, "Ketu")).toMatchObject({ signIndex: 9, house: 10 });
    expect(r.unplaced).toEqual(["Sun", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"]);
    expect(r.conflicts).toEqual([]);
    expect(r.unrecognised).toEqual([]);
    expect(r.fillRest).toBe(false);
  });

  it("2. parses sentences with a shared place and a trailing retrograde clause", () => {
    const r = parseChartText("Leo lagna. Sun and Mercury in 10th. Saturn in Libra, retrograde");
    expect(r.ascendantSignIndex).toBe(4);
    // Whole sign: house 10 from Leo is Taurus.
    expect(placed(r, "Sun")).toMatchObject({ signIndex: 1, house: 10, retrograde: false });
    expect(placed(r, "Mercury")).toMatchObject({ signIndex: 1, house: 10 });
    expect(placed(r, "Saturn")).toMatchObject({ signIndex: 6, retrograde: true });
    expect(r.conflicts).toEqual([]);
    expect(r.unrecognised).toEqual([]);
  });

  it("3. parses Sanskrit names, free word order and any casing", () => {
    const r = parseChartText("Mangal in 7th, Shani in 3rd, Chandra in Rohini");
    // Houses without an ascendant stay unresolved, with one shared message.
    expect(r.missing.map((m) => m.message)).toEqual([ASC_MESSAGE]);
    expect(placed(r, "Mars")).toMatchObject({ house: 7, signIndex: null });
    expect(placed(r, "Saturn")).toMatchObject({ house: 3, signIndex: null });
    // Rohini (nakshatra 3) lies wholly in Taurus.
    expect(placed(r, "Moon")).toMatchObject({ nakshatraIndex: 3, signIndex: 1, pada: null });

    expect(placed(parseChartText("4th house Rahu"), "Rahu")).toMatchObject({
      house: 4,
      signIndex: null,
    });
    expect(placed(parseChartText("house 2 Moon"), "Moon")).toMatchObject({ house: 2 });

    const caps = parseChartText("ARIES ASCENDANT, moon in taurus");
    expect(caps.ascendantSignIndex).toBe(0);
    expect(placed(caps, "Moon")).toMatchObject({ signIndex: 1 });
  });

  it("4. parses degrees and nakshatra+pada in both word orders", () => {
    expect(placed(parseChartText("Jupiter 15 degrees Cancer"), "Jupiter")).toMatchObject({
      signIndex: 3,
      degree: 15,
      house: null,
    });
    expect(placed(parseChartText("Sun 15° Aries"), "Sun")).toMatchObject({
      signIndex: 0,
      degree: 15,
    });
    expect(placed(parseChartText("Mars 10 deg Leo"), "Mars")).toMatchObject({
      signIndex: 4,
      degree: 10,
    });
    expect(placed(parseChartText("Moon in Rohini pada 2"), "Moon")).toMatchObject({
      nakshatraIndex: 3,
      pada: 2,
      signIndex: 1,
    });
    // Krittika pada 3 starts at 33°20' — Taurus side of the Aries/Taurus boundary.
    expect(placed(parseChartText("Moon pada 3 of Krittika"), "Moon")).toMatchObject({
      nakshatraIndex: 2,
      pada: 3,
      signIndex: 1,
    });
  });

  it("5. sets fillRest for 'fill the rest' without reporting it", () => {
    const r = parseChartText("Moon in Taurus, fill the rest");
    expect(r.fillRest).toBe(true);
    expect(r.unrecognised).toEqual([]);
    expect(placed(r, "Moon")).toMatchObject({ signIndex: 1 });

    expect(parseChartText("Fill The Rest").fillRest).toBe(true);
    expect(parseChartText("Moon in Taurus").fillRest).toBe(false);
  });

  it("6. keeps house placements unresolved without an ascendant", () => {
    const r = parseChartText("Moon in 5th house");
    const moon = placed(r, "Moon");
    expect(moon.house).toBe(5);
    expect(moon.signIndex).toBeNull();
    expect(r.missing.map((m) => m.message)).toEqual([ASC_MESSAGE]);
    expect(r.conflicts).toEqual([]);
  });

  it("7. reports conflicts instead of resolving them", () => {
    const moon = parseChartText("Moon in Taurus, Moon in Leo");
    expect(moon.conflicts).toHaveLength(1);
    expect(moon.conflicts[0].message).toContain("Taurus");
    expect(moon.conflicts[0].message).toContain("Leo");

    const rk = parseChartText("Rahu in Aries, Ketu in Gemini");
    expect(rk.conflicts).toHaveLength(1);

    // Named consistently: fine, and not duplicated.
    const consistent = parseChartText("Rahu in Aries, Ketu in Libra");
    expect(consistent.conflicts).toEqual([]);
    expect(consistent.placements).toHaveLength(2);
    expect(placed(consistent, "Rahu")).toMatchObject({ signIndex: 0 });
    expect(placed(consistent, "Ketu")).toMatchObject({ signIndex: 6 });

    // Naming one places the other 180° away.
    const auto = parseChartText("Rahu in Cancer");
    expect(auto.placements).toHaveLength(2);
    expect(placed(auto, "Ketu")).toMatchObject({ signIndex: 9 });

    // Same place twice is not a conflict.
    const dup = parseChartText("Sun in Aries. Sun in Aries");
    expect(dup.placements).toHaveLength(1);
    expect(dup.conflicts).toEqual([]);

    // A degree-only mention refines the placed planet instead of conflicting.
    const merged = parseChartText("Moon in Taurus, Moon 15 degrees");
    expect(merged.placements).toHaveLength(1);
    expect(placed(merged, "Moon")).toMatchObject({ signIndex: 1, degree: 15 });
    expect(merged.conflicts).toEqual([]);
  });

  it("checks nodes after mixed sign/house resolution in both orders", () => {
    for (const text of [
      "Aries ascendant, Rahu in Aries, Ketu in 1st house",
      "Aries ascendant, Rahu in 1st house, Ketu in Aries",
    ]) {
      const result = parseChartText(text);
      expect(result.conflicts.length).toBeGreaterThan(0);
      expect(result.conflicts[0].message).toContain("opposite");
    }
  });

  it("rejects degree/sign/nakshatra contradictions instead of mixing incompatible fields", () => {
    const result = parseChartText("Moon 15 degrees Aries in Rohini");
    expect(result.conflicts.length).toBeGreaterThan(0);
    expect(result.conflicts[0].message).toContain("Rohini");
  });

  it.each([
    ["house 0", "Moon in house 0", "0"],
    ["house 13", "Moon in house 13", "13"],
    ["13th house", "Moon in 13th", "13"],
    ["30 degrees", "Jupiter 30 degrees Cancer", "30"],
    ["45 degrees", "Jupiter 45 degrees Cancer", "45"],
    ["negative degrees", "Moon -5 degrees Aries", "-5"],
    ["malformed degrees", "Moon 15.2.3 degrees Aries", "15.2.3"],
  ])("reports an invalid %s instead of erasing it", (_label, text, offending) => {
    const result = parseChartText(text);
    expect(result.conflicts.length).toBeGreaterThan(0);
    expect(JSON.stringify(result.conflicts)).toContain(offending);
  });

  it("8. quotes unrecognised fragments and guards empty/overlong input", () => {
    const garden = parseChartText("Moon in the garden");
    expect(garden.unrecognised.map((i) => i.text)).toContain("garden");
    expect(placed(garden, "Moon")).toMatchObject({ signIndex: null });

    const empty = parseChartText("");
    expect(empty.placements).toEqual([]);
    expect(empty.conflicts).toEqual([]);
    expect(empty.unrecognised).toEqual([]);
    expect(empty.missing).toEqual([]);
    expect(empty.ascendantSignIndex).toBeNull();
    expect(empty.fillRest).toBe(false);

    const long = parseChartText("x".repeat(5000));
    expect(long.placements).toEqual([]);
    expect(
      [...long.unrecognised, ...long.conflicts, ...long.missing].some((i) =>
        i.message.toLowerCase().includes("too long")
      )
    ).toBe(true);

    // Hindi script and emoji: no throw, fragments quoted, nothing placed.
    const hindi = parseChartText("मंगल ♌");
    expect(hindi.placements).toEqual([]);
    expect(hindi.unrecognised.length).toBeGreaterThan(0);
  });

  it("9. splits on commas, and, with, semicolons and new lines", () => {
    const r = parseChartText(
      "Sun in Aries; Moon in Taurus\nMars in Gemini with Mercury in Cancer"
    );
    expect(r.placements).toHaveLength(4);
    expect(placed(r, "Sun")).toMatchObject({ signIndex: 0 });
    expect(placed(r, "Moon")).toMatchObject({ signIndex: 1 });
    expect(placed(r, "Mars")).toMatchObject({ signIndex: 2 });
    expect(placed(r, "Mercury")).toMatchObject({ signIndex: 3 });

    expect(parseChartText("Sun in Aries and Moon in Taurus").placements).toHaveLength(2);
  });
});

describe("parseChartText — brief variants and guards", () => {
  it("accepts ascendant words in any order and reports conflicting ascendants", () => {
    expect(parseChartText("rising Taurus").ascendantSignIndex).toBe(1);
    expect(parseChartText("asc Gemini").ascendantSignIndex).toBe(2);

    const conflict = parseChartText("Aries ascendant, Leo lagna");
    expect(conflict.ascendantSignIndex).toBe(0);
    expect(conflict.conflicts).toHaveLength(1);
    expect(conflict.conflicts[0].message).toContain("Aries");
    expect(conflict.conflicts[0].message).toContain("Leo");
  });

  it("parses every retrograde form", () => {
    expect(placed(parseChartText("Saturn in Libra ℞"), "Saturn")).toMatchObject({
      retrograde: true,
    });
    expect(placed(parseChartText("Mars retrograde in Leo"), "Mars")).toMatchObject({
      retrograde: true,
      signIndex: 4,
    });
    expect(placed(parseChartText("Jupiter retro in Aries"), "Jupiter")).toMatchObject({
      retrograde: true,
    });
  });

  it("accepts ordinal words and 'in <ordinal>' without the house word", () => {
    expect(placed(parseChartText("Sun in the first house"), "Sun")).toMatchObject({ house: 1 });
    expect(placed(parseChartText("Moon in 2nd"), "Moon")).toMatchObject({ house: 2 });
  });

  it("keeps the exact source fragment on each placement", () => {
    const r = parseChartText("Moon in 2nd house, Rahu in 4th house");
    expect(placed(r, "Moon").source).toBe("Moon in 2nd house");
    // The auto-placed Ketu carries the fragment that implied it.
    expect(placed(r, "Ketu").source).toBe("Rahu in 4th house");
    expect(placed(parseChartText("Jupiter 15 degrees Cancer"), "Jupiter").source).toBe(
      "Jupiter 15 degrees Cancer"
    );
  });

  it("enforces the 500-character limit at the boundary", () => {
    expect(MAX_CHART_TEXT_LENGTH).toBe(500);
    const ok = parseChartText("a".repeat(MAX_CHART_TEXT_LENGTH));
    expect(ok.unrecognised.some((i) => i.message.includes("too long"))).toBe(false);

    const over = parseChartText("a".repeat(MAX_CHART_TEXT_LENGTH + 1));
    expect(over.placements).toEqual([]);
    expect(over.unrecognised.some((i) => i.message.includes("too long"))).toBe(true);
  });

  it("reports a nakshatra that straddles two signs instead of guessing", () => {
    // Chitra spans Virgo 23°20' to Libra 6°40' — the pada is needed.
    const r = parseChartText("Moon in Chitra");
    expect(placed(r, "Moon")).toMatchObject({ nakshatraIndex: 13, signIndex: null });
    expect(r.missing.length).toBe(1);
    expect(r.missing[0].message).toContain("pada");

    const withPada = parseChartText("Moon in Chitra pada 1");
    expect(placed(withPada, "Moon")).toMatchObject({ nakshatraIndex: 13, signIndex: 5 });
  });
});
