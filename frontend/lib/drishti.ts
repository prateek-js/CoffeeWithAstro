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

/** Classical benefic/malefic nature of `planetName`'s aspect, given the other bodies on the chart. */
export function aspectNature(planetName: string, subjects: readonly DrishtiSubject[]): AspectNature {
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
export function aspectNatureReason(planetName: string, subjects: readonly DrishtiSubject[]): string {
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
export function planetsAspectingHouse(
  planets: DrishtiSubject[],
  house: number,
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
          nature: aspectNature(planet.name, planets),
          natureReason: aspectNatureReason(planet.name, planets),
        });
      }
    }
  }
  return results.sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Groups `aspects` by the house each aspect is cast from, for highlighting
 * those source houses on the chart. When a house casts aspects of both
 * natures onto the selected house, "negative" wins (a malefic influence is
 * traditionally not cancelled out by a simultaneous benefic one).
 */
export function aspectSourceHouseNatures(
  aspects: readonly DrishtiAspect[],
): Map<number, AspectNature> {
  const natures = new Map<number, AspectNature>();
  for (const aspect of aspects) {
    const existing = natures.get(aspect.fromHouse);
    if (existing !== "negative") natures.set(aspect.fromHouse, aspect.nature);
  }
  return natures;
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
        nature: aspectNature(planet.name, planets),
        natureReason: aspectNatureReason(planet.name, planets),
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
 * house, "negative" takes precedence.
 */
export function aspectTargetHouseNatures(
  aspects: readonly DrishtiAspect[],
): Map<number, AspectNature> {
  const natures = new Map<number, AspectNature>();
  for (const aspect of aspects) {
    if (aspect.targetHouse === undefined) continue;
    const existing = natures.get(aspect.targetHouse);
    if (existing !== "negative") natures.set(aspect.targetHouse, aspect.nature);
  }
  return natures;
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
