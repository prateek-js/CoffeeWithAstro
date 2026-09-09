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
}

export interface DrishtiAspect {
  /** Name of the aspecting planet, e.g. "Mars". */
  name: string;
  /** Ordinal label of the aspect thrown, e.g. "4th aspect". */
  aspect: string;
  /** House the aspecting planet occupies (1-12). */
  fromHouse: number;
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
        });
      }
    }
  }
  return results.sort((a, b) => a.name.localeCompare(b.name));
}
