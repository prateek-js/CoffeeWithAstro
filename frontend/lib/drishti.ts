/**
 * Classical Parashari Graha Drishti (planetary aspects), computed client-side
 * from whole-sign house numbers — TASK-008.
 *
 * Deliberately NOT a backend module: the Bhava inspector only needs sign-count
 * math, and every `ChartPlanet.house_number` is already derived coordinate-
 * consistently (sidereal, via the `chalit` join — see `types/chart.ts`), so
 * house arithmetic here is equivalent to sign-count drishti without re-deriving
 * the Ascendant sign (which would reintroduce the tropical `house_cusps`
 * mismatch).
 *
 * Conventions (Parashari):
 *  - Every planet aspects the 7th house from itself.
 *  - Mars additionally aspects 4th and 8th; Jupiter 5th and 9th; Saturn
 *    3rd and 10th (the "special aspects").
 *  - Rahu/Ketu cast 5th, 7th and 9th — the common modern Parashari
 *    convention (some schools give the nodes no aspects at all; flagged in
 *    docs/tasks.md TASK-008 as the convention chosen).
 *  - Outer planets (Uranus/Neptune/Pluto) and the Ascendant are not
 *    classical bodies and cast no drishti.
 */

export interface DrishtiSubject {
  name: string;
  house_number: number;
  /** Sidereal zodiac sign index (0-11, 0 = Aries). If omitted, derived from house_number and ascSignIndex. */
  sign_index?: number;
  /** Sidereal ecliptic longitude, 0-360. Needed only to classify Moon's paksha for `aspectNature`. */
  longitude?: number;
}

export interface DrishtiAspect {
  /** Name of the aspecting planet, e.g. "Mars". */
  name: string;
  /** Ordinal label of the aspect thrown, e.g. "4th aspect". */
  aspect: string;
  /** House the aspecting planet occupies (1-12). */
  fromHouse: number;
  /** House the aspect falls on (1-12). */
  targetHouse?: number;
  /** Whether this aspect is classically benefic ("positive") or malefic ("negative"). */
  nature: AspectNature;
  /** Human-readable rationale for `nature`, e.g. "Waxing Moon (Shukla Paksha)". */
  natureReason: string;
}

export type AspectNature = "positive" | "negative";
export type HouseAspectNature = "positive" | "negative" | "mixed";

export interface HouseAspectCounts {
  positiveCount: number;
  negativeCount: number;
}

/**
 * Full classical Parashari Functional Benefic / Malefic classifications
 * by Lagna (Ascendant sign index, 0 = Aries to 11 = Pisces).
 * BPHS Chapter 34 (Planetary Characteristics According to Ascendant).
 */
export interface FunctionalClassification {
  nature: AspectNature;
  reason: string;
}

export const FUNCTIONAL_CLASSIFICATIONS: Record<number, Record<string, FunctionalClassification>> = {
  // 0: Aries (Mesha)
  0: {
    Sun: { nature: "positive", reason: "Functional benefic · rules 5th house (Trikona)" },
    Moon: { nature: "positive", reason: "Functional benefic · rules 4th house (Kendra)" },
    Mars: { nature: "positive", reason: "Lagna lord · rules 1st house (Ascendant)" },
    Mercury: { nature: "negative", reason: "Functional malefic · rules 3rd & 6th houses (Dusthana)" },
    Jupiter: { nature: "positive", reason: "Functional benefic · rules 9th house (Trikona)" },
    Venus: { nature: "negative", reason: "Functional malefic · dual Maraka (rules 2nd & 7th houses)" },
    Saturn: { nature: "negative", reason: "Functional malefic · rules 10th & 11th houses (Trishadaya)" },
  },
  // 1: Taurus (Vrishabha)
  1: {
    Sun: { nature: "positive", reason: "Neutral/Benefic · rules 4th house (Kendra)" },
    Moon: { nature: "negative", reason: "Functional malefic · rules 3rd house (Trishadaya)" },
    Mars: { nature: "negative", reason: "Functional malefic · Maraka & 12th lord (rules 7th & 12th)" },
    Mercury: { nature: "positive", reason: "Functional benefic · rules 2nd & 5th house (Trikona)" },
    Jupiter: { nature: "negative", reason: "Functional malefic · rules 8th & 11th houses (Dusthana)" },
    Venus: { nature: "positive", reason: "Lagna lord · rules 1st house (Ascendant)" },
    Saturn: { nature: "positive", reason: "Functional Yogakaraka · rules 9th (Trikona) & 10th (Kendra)" },
  },
  // 2: Gemini (Mithuna)
  2: {
    Sun: { nature: "negative", reason: "Functional malefic · rules 3rd house (Trishadaya)" },
    Moon: { nature: "negative", reason: "Functional malefic · Maraka lord (rules 2nd house)" },
    Mars: { nature: "negative", reason: "Functional malefic · rules 6th & 11th houses (Dusthana)" },
    Mercury: { nature: "positive", reason: "Lagna lord · rules 1st house (Ascendant)" },
    Jupiter: { nature: "negative", reason: "Functional malefic / Badhaka · Kendradhipati Dosha (rules 7th & 10th)" },
    Venus: { nature: "positive", reason: "Functional benefic · rules 5th house (Trikona)" },
    Saturn: { nature: "positive", reason: "Functional benefic · rules 8th & 9th house (Trikona)" },
  },
  // 3: Cancer (Karka)
  3: {
    Sun: { nature: "negative", reason: "Maraka lord · rules 2nd house" },
    Moon: { nature: "positive", reason: "Lagna lord · rules 1st house (Ascendant)" },
    Mars: { nature: "positive", reason: "Functional Yogakaraka · rules 5th (Trikona) & 10th (Kendra)" },
    Mercury: { nature: "negative", reason: "Functional malefic · rules 3rd & 12th houses (Dusthana)" },
    Jupiter: { nature: "positive", reason: "Functional benefic · rules 6th & 9th house (Trikona)" },
    Venus: { nature: "negative", reason: "Functional malefic · rules 4th & 11th house (Trishadaya)" },
    Saturn: { nature: "negative", reason: "Functional malefic · rules 7th (Maraka) & 8th houses" },
  },
  // 4: Leo (Simha)
  4: {
    Sun: { nature: "positive", reason: "Lagna lord · rules 1st house (Ascendant)" },
    Moon: { nature: "negative", reason: "Dusthana lord · rules 12th house" },
    Mars: { nature: "positive", reason: "Functional Yogakaraka · rules 4th (Kendra) & 9th (Trikona)" },
    Mercury: { nature: "negative", reason: "Functional malefic · rules 2nd & 11th house (Trishadaya)" },
    Jupiter: { nature: "positive", reason: "Functional benefic · rules 5th house (Trikona)" },
    Venus: { nature: "negative", reason: "Functional malefic · rules 3rd house (Trishadaya) & 10th" },
    Saturn: { nature: "negative", reason: "Functional malefic · rules 6th (Dusthana) & 7th (Maraka)" },
  },
  // 5: Virgo (Kanya)
  5: {
    Sun: { nature: "negative", reason: "Dusthana lord · rules 12th house" },
    Moon: { nature: "negative", reason: "Functional malefic · rules 11th house (Trishadaya)" },
    Mars: { nature: "negative", reason: "Functional malefic · rules 3rd & 8th houses (Dusthana)" },
    Mercury: { nature: "positive", reason: "Lagna lord · rules 1st house (Ascendant)" },
    Jupiter: { nature: "negative", reason: "Functional malefic / Badhaka · Kendradhipati Dosha (rules 4th & 7th)" },
    Venus: { nature: "positive", reason: "Functional benefic · rules 2nd & 9th house (Trikona)" },
    Saturn: { nature: "positive", reason: "Functional benefic · rules 5th house (Trikona)" },
  },
  // 6: Libra (Tula)
  6: {
    Sun: { nature: "negative", reason: "Functional malefic · rules 11th house (Trishadaya)" },
    Moon: { nature: "positive", reason: "Functional benefic · rules 10th house (Kendra)" },
    Mars: { nature: "negative", reason: "Functional malefic · dual Maraka (rules 2nd & 7th houses)" },
    Mercury: { nature: "positive", reason: "Functional benefic · rules 9th house (Trikona)" },
    Jupiter: { nature: "negative", reason: "Functional malefic · rules 3rd & 6th houses (Dusthana)" },
    Venus: { nature: "positive", reason: "Lagna lord · rules 1st house (Ascendant)" },
    Saturn: { nature: "positive", reason: "Functional Yogakaraka · rules 4th (Kendra) & 5th (Trikona)" },
  },
  // 7: Scorpio (Vrishchika)
  7: {
    Sun: { nature: "positive", reason: "Functional benefic · rules 10th house (Kendra)" },
    Moon: { nature: "positive", reason: "Functional benefic · rules 9th house (Trikona)" },
    Mars: { nature: "positive", reason: "Lagna lord · rules 1st house (Ascendant)" },
    Mercury: { nature: "negative", reason: "Functional malefic · rules 8th & 11th houses (Dusthana)" },
    Jupiter: { nature: "positive", reason: "Functional benefic · rules 2nd & 5th house (Trikona)" },
    Venus: { nature: "negative", reason: "Functional malefic · Maraka & 12th lord (rules 7th & 12th)" },
    Saturn: { nature: "negative", reason: "Functional malefic · rules 3rd house (Trishadaya)" },
  },
  // 8: Sagittarius (Dhanu)
  8: {
    Sun: { nature: "positive", reason: "Functional benefic · rules 9th house (Trikona)" },
    Moon: { nature: "negative", reason: "Dusthana lord · rules 8th house" },
    Mars: { nature: "positive", reason: "Functional benefic · rules 5th house (Trikona)" },
    Mercury: { nature: "negative", reason: "Functional malefic / Badhaka · Kendradhipati Dosha (rules 7th & 10th)" },
    Jupiter: { nature: "positive", reason: "Lagna lord · rules 1st house (Ascendant)" },
    Venus: { nature: "negative", reason: "Functional malefic · rules 6th & 11th houses (Trishadaya)" },
    Saturn: { nature: "negative", reason: "Functional malefic · rules 2nd & 3rd houses (Trishadaya)" },
  },
  // 9: Capricorn (Makara)
  9: {
    Sun: { nature: "negative", reason: "Dusthana lord · rules 8th house" },
    Moon: { nature: "negative", reason: "Maraka lord · rules 7th house" },
    Mars: { nature: "negative", reason: "Functional malefic / Badhaka · rules 4th & 11th houses" },
    Mercury: { nature: "positive", reason: "Functional benefic · rules 6th & 9th house (Trikona)" },
    Jupiter: { nature: "negative", reason: "Functional malefic · rules 3rd & 12th houses (Dusthana)" },
    Venus: { nature: "positive", reason: "Functional Yogakaraka · rules 5th (Trikona) & 10th (Kendra)" },
    Saturn: { nature: "positive", reason: "Lagna lord · rules 1st house (Ascendant)" },
  },
  // 10: Aquarius (Kumbha)
  10: {
    Sun: { nature: "negative", reason: "Maraka lord · rules 7th house" },
    Moon: { nature: "negative", reason: "Dusthana lord · rules 6th house" },
    Mars: { nature: "negative", reason: "Functional malefic · rules 3rd house (Trishadaya) & 10th" },
    Mercury: { nature: "positive", reason: "Functional benefic · rules 5th house (Trikona)" },
    Jupiter: { nature: "negative", reason: "Functional malefic · rules 2nd & 11th house (Trishadaya)" },
    Venus: { nature: "positive", reason: "Functional Yogakaraka · rules 4th (Kendra) & 9th (Trikona)" },
    Saturn: { nature: "positive", reason: "Lagna lord · rules 1st house (Ascendant)" },
  },
  // 11: Pisces (Meena)
  11: {
    Sun: { nature: "negative", reason: "Dusthana lord · rules 6th house" },
    Moon: { nature: "positive", reason: "Functional benefic · rules 5th house (Trikona)" },
    Mars: { nature: "positive", reason: "Functional benefic · rules 2nd & 9th house (Trikona)" },
    Mercury: { nature: "negative", reason: "Functional malefic / Badhaka · Kendradhipati Dosha (rules 4th & 7th)" },
    Jupiter: { nature: "positive", reason: "Lagna lord · rules 1st house (Ascendant)" },
    Venus: { nature: "negative", reason: "Functional malefic · rules 3rd & 8th houses (Dusthana)" },
    Saturn: { nature: "negative", reason: "Functional malefic · rules 11th & 12th houses (Dusthana)" },
  },
};

/**
 * Classical zodiac sign lords (0 = Aries to 11 = Pisces).
 * Used to determine the dispositor of shadow planets (Rahu / Ketu).
 */
export const SIGN_LORDS: readonly string[] = [
  "Mars",    // 0: Aries
  "Venus",   // 1: Taurus
  "Mercury", // 2: Gemini
  "Moon",    // 3: Cancer
  "Sun",     // 4: Leo
  "Mercury", // 5: Virgo
  "Venus",   // 6: Libra
  "Mars",    // 7: Scorpio
  "Jupiter", // 8: Sagittarius
  "Saturn",  // 9: Capricorn
  "Saturn",  // 10: Aquarius
  "Jupiter", // 11: Pisces
];

/**
 * Returns the dispositor (ruler of the sign/house occupied) for Rahu or Ketu.
 */
export function nodeDispositor(
  planetName: string,
  subjects: readonly DrishtiSubject[],
  ascSignIndex: number,
): { dispositor: string; houseNumber: number } | null {
  const node = subjects.find((p) => p.name === planetName);
  if (!node) return null;
  const signIndex =
    node.sign_index !== undefined
      ? node.sign_index
      : (((ascSignIndex + node.house_number - 1) % 12 + 12) % 12);
  const dispositor = SIGN_LORDS[signIndex];
  if (!dispositor) return null;
  return { dispositor, houseNumber: node.house_number };
}

/** Naturally benefic/malefic Parashari classification, independent of the ascendant. */
const NATURAL_BENEFICS = new Set(["Jupiter", "Venus"]);
const NATURAL_MALEFICS = new Set(["Sun", "Mars", "Saturn", "Rahu", "Ketu"]);

/** Shukla Paksha (waxing) when the Moon is 0-180° ahead of the Sun; defaults to waxing if longitudes are missing. */
function isMoonWaxing(subjects: readonly DrishtiSubject[]): boolean {
  const moon = subjects.find((p) => p.name === "Moon");
  const sun = subjects.find((p) => p.name === "Sun");
  if (moon?.longitude === undefined || sun?.longitude === undefined) return true;
  const distance = ((moon.longitude - sun.longitude) % 360 + 360) % 360;
  return distance < 180;
}

/** Mercury is afflicted (treated as malefic) when a natural malefic occupies its house. */
function isMercuryAfflicted(subjects: readonly DrishtiSubject[], mercuryHouse: number): boolean {
  return subjects.some((p) => NATURAL_MALEFICS.has(p.name) && p.house_number === mercuryHouse);
}

/**
 * Benefic/malefic nature of `planetName`'s aspect.
 * When `ascSignIndex` is provided (0-11, 0 = Aries), computes full Functional (Lagna-based
 * Yogakaraka / Dusthana / Kendra) classification. Rahu and Ketu adopt the functional nature
 * of their dispositor (ruler of the sign/house occupied). Otherwise falls back to classical
 * Natural (Naisargika) classification.
 */
export function aspectNature(
  planetName: string,
  subjects: readonly DrishtiSubject[],
  ascSignIndex?: number,
): AspectNature {
  if (ascSignIndex !== undefined) {
    const table = FUNCTIONAL_CLASSIFICATIONS[ascSignIndex];
    if (table && table[planetName]) {
      return table[planetName].nature;
    }

    // Rahu and Ketu adopt the functional nature of their dispositor
    if (planetName === "Rahu" || planetName === "Ketu") {
      const disp = nodeDispositor(planetName, subjects, ascSignIndex);
      if (disp && table && table[disp.dispositor]) {
        return table[disp.dispositor].nature;
      }
    }
  }

  // Natural (Naisargika) fallback
  if (NATURAL_BENEFICS.has(planetName)) return "positive";
  if (NATURAL_MALEFICS.has(planetName)) return "negative";
  if (planetName === "Moon") return isMoonWaxing(subjects) ? "positive" : "negative";
  if (planetName === "Mercury") {
    const mercury = subjects.find((p) => p.name === "Mercury");
    if (!mercury) return "positive";
    return isMercuryAfflicted(subjects, mercury.house_number) ? "negative" : "positive";
  }
  return "positive";
}

/** Human-readable rationale behind `aspectNature`'s classification of `planetName`. */
export function aspectNatureReason(
  planetName: string,
  subjects: readonly DrishtiSubject[],
  ascSignIndex?: number,
): string {
  if (ascSignIndex !== undefined) {
    const table = FUNCTIONAL_CLASSIFICATIONS[ascSignIndex];
    if (table && table[planetName]) {
      return table[planetName].reason;
    }

    // Rahu and Ketu adopt the functional nature of their dispositor
    if (planetName === "Rahu" || planetName === "Ketu") {
      const disp = nodeDispositor(planetName, subjects, ascSignIndex);
      if (disp && table && table[disp.dispositor]) {
        return `Adopts nature of dispositor ${disp.dispositor} in house ${disp.houseNumber} (${table[disp.dispositor].reason})`;
      }
    }
  }

  // Natural (Naisargika) fallback
  if (NATURAL_BENEFICS.has(planetName)) return "Natural benefic";
  if (NATURAL_MALEFICS.has(planetName)) return "Natural malefic";
  if (planetName === "Moon") {
    return isMoonWaxing(subjects) ? "Waxing Moon (Shukla Paksha)" : "Waning Moon (Krishna Paksha)";
  }
  if (planetName === "Mercury") {
    const mercury = subjects.find((p) => p.name === "Mercury");
    if (!mercury) return "Unafflicted";
    return isMercuryAfflicted(subjects, mercury.house_number)
      ? "Conjunct a natural malefic in its own house"
      : "Unafflicted";
  }
  return "Not a classical benefic or malefic";
}

/** Sign-count offsets (0-based) of the houses each planet aspects. */
export const DRISHTI_ASPECT_OFFSETS: Readonly<Record<string, readonly number[]>> = {
  Sun: [6],
  Moon: [6],
  Mercury: [6],
  Venus: [6],
  Mars: [3, 6, 7],
  Jupiter: [4, 6, 8],
  Saturn: [2, 6, 9],
  Rahu: [4, 6, 8],
  Ketu: [4, 6, 8],
};

function ordinalAspectLabel(offset: number): string {
  const house = offset + 1;
  const suffix =
    house % 100 >= 11 && house % 100 <= 13
      ? "th"
      : house % 10 === 1
        ? "st"
        : house % 10 === 2
          ? "nd"
          : house % 10 === 3
            ? "rd"
            : "th";
  return `${house}${suffix} aspect`;
}

/** Houses (1-12) aspected by `planetName`, ascending. Unknown names cast none. */
export function drishtiHousesFrom(planetName: string, fromHouse: number): number[] {
  const offsets = DRISHTI_ASPECT_OFFSETS[planetName];
  if (!offsets) return [];
  return offsets
    .map((offset) => ((fromHouse - 1 + offset) % 12) + 1)
    .sort((a, b) => a - b);
}

/**
 * Planets whose drishti falls on `house`, one entry per (planet, aspect)
 * pair — a planet throwing multiple aspects onto the same house appears
 * once per aspect (e.g. Mars on the 4th and 8th from itself). Occupants of
 * `house` itself never appear: no drishti offset is 0.
 */
/**
 * Planets whose drishti falls on `house`, one entry per (planet, aspect)
 * pair — a planet throwing multiple aspects onto the same house appears
 * once per aspect (e.g. Mars on the 4th and 8th from itself). Occupants of
 * `house` itself never appear: no drishti offset is 0.
 */
export function planetsAspectingHouse(
  planets: DrishtiSubject[],
  house: number,
  ascSignIndex?: number,
): DrishtiAspect[] {
  const results: DrishtiAspect[] = [];
  for (const planet of planets) {
    const offsets = DRISHTI_ASPECT_OFFSETS[planet.name];
    if (!offsets) continue;
    for (const offset of offsets) {
      const targetHouse = ((planet.house_number - 1 + offset) % 12) + 1;
      if (targetHouse === house) {
        results.push({
          name: planet.name,
          aspect: ordinalAspectLabel(offset),
          fromHouse: planet.house_number,
          targetHouse: house,
          nature: aspectNature(planet.name, planets, ascSignIndex),
          natureReason: aspectNatureReason(planet.name, planets, ascSignIndex),
        });
      }
    }
  }
  return results.sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Computes the aspect breakdown (positive and negative counts) for each connected house.
 */
export function aspectHousePairCounts(
  aspects: readonly DrishtiAspect[],
  mode: "outgoing" | "incoming" = "outgoing",
): Map<number, HouseAspectCounts> {
  const map = new Map<number, HouseAspectCounts>();
  for (const aspect of aspects) {
    const house = mode === "outgoing" ? aspect.targetHouse : aspect.fromHouse;
    if (house === undefined) continue;
    const current = map.get(house) ?? { positiveCount: 0, negativeCount: 0 };
    if (aspect.nature === "positive") {
      current.positiveCount += 1;
    } else {
      current.negativeCount += 1;
    }
    map.set(house, current);
  }
  return map;
}

/**
 * Returns the overall aspect nature ("positive", "negative", or "mixed") for each connected house.
 */
export function aspectHouseNatures(
  aspects: readonly DrishtiAspect[],
  mode: "outgoing" | "incoming" = "outgoing",
): Map<number, HouseAspectNature> {
  const pairCounts = aspectHousePairCounts(aspects, mode);
  const result = new Map<number, HouseAspectNature>();
  for (const [house, counts] of pairCounts.entries()) {
    if (counts.positiveCount > 0 && counts.negativeCount > 0) {
      result.set(house, "mixed");
    } else if (counts.positiveCount > 0) {
      result.set(house, "positive");
    } else if (counts.negativeCount > 0) {
      result.set(house, "negative");
    }
  }
  return result;
}

/**
 * Groups `aspects` by the house each aspect is cast from, for highlighting
 * those source houses on the chart. When a house casts aspects of both
 * natures onto the selected house, "mixed" is returned.
 */
export function aspectSourceHouseNatures(
  aspects: readonly DrishtiAspect[],
): Map<number, HouseAspectNature> {
  return aspectHouseNatures(aspects, "incoming");
}

/**
 * Number of distinct planets casting a drishti aspect from each source
 * house — used to badge a single aspect arrow/glow with "×N" when several
 * occupants of the same house all aspect the target, instead of drawing one
 * arrow per planet.
 */
export function aspectSourceHouseCounts(
  aspects: readonly DrishtiAspect[],
): Map<number, number> {
  const counts = new Map<number, number>();
  for (const aspect of aspects) {
    counts.set(aspect.fromHouse, (counts.get(aspect.fromHouse) ?? 0) + 1);
  }
  return counts;
}

/**
 * All drishti aspects cast by planets occupying `fromHouse` onto other houses.
 * For each occupant of `fromHouse`, computes all target houses it aspects
 * based on DRISHTI_ASPECT_OFFSETS.
 */
export function aspectsCastFromHouse(
  planets: readonly DrishtiSubject[],
  fromHouse: number,
  ascSignIndex?: number,
): DrishtiAspect[] {
  const results: DrishtiAspect[] = [];
  const occupants = planets.filter((p) => p.house_number === fromHouse);

  for (const planet of occupants) {
    const offsets = DRISHTI_ASPECT_OFFSETS[planet.name];
    if (!offsets) continue;
    for (const offset of offsets) {
      const targetHouse = ((fromHouse - 1 + offset) % 12) + 1;
      results.push({
        name: planet.name,
        aspect: ordinalAspectLabel(offset),
        fromHouse,
        targetHouse,
        nature: aspectNature(planet.name, planets, ascSignIndex),
        natureReason: aspectNatureReason(planet.name, planets, ascSignIndex),
      });
    }
  }

  return results.sort(
    (a, b) =>
      (a.targetHouse ?? 0) - (b.targetHouse ?? 0) ||
      a.name.localeCompare(b.name)
  );
}

/**
 * Groups aspects cast from a house by their target house, for highlighting
 * the target houses on the chart. When multiple aspects fall on the target
 * house with opposing natures, "mixed" is returned.
 */
export function aspectTargetHouseNatures(
  aspects: readonly DrishtiAspect[],
): Map<number, HouseAspectNature> {
  return aspectHouseNatures(aspects, "outgoing");
}

/**
 * Number of distinct aspects cast onto each target house from the selected house.
 */
export function aspectTargetHouseCounts(
  aspects: readonly DrishtiAspect[],
): Map<number, number> {
  const counts = new Map<number, number>();
  for (const aspect of aspects) {
    if (aspect.targetHouse === undefined) continue;
    counts.set(aspect.targetHouse, (counts.get(aspect.targetHouse) ?? 0) + 1);
  }
  return counts;
}
