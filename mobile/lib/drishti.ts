/**
 * Classical Parashari Graha Drishti (planetary aspects), computed client-side
 * from whole-sign house numbers — TASK-008.
 *
 * Mirrors `frontend/lib/drishti.ts` exactly; keep both in sync. Pure
 * sign-count math (no ephemeris): every `ChartPlanet.house_number` is already
 * derived coordinate-consistently via the `chalit` join (`types/chart.ts`),
 * so house arithmetic here equals sign-count drishti.
 *
 * Conventions (Parashari): 7th for all; Mars 4th/8th; Jupiter 5th/9th;
 * Saturn 3rd/10th; Rahu/Ketu 5th/7th/9th (modern convention — flagged in
 * docs/tasks.md TASK-008). Outer planets and the Ascendant cast none.
 */

export interface DrishtiSubject {
  name: string;
  house_number: number;
}

export interface DrishtiAspect {
  name: string;
  aspect: string;
  fromHouse: number;
}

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
 * pair, sorted by planet name.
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
