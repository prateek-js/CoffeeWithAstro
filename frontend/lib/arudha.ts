import { SIGN_NAMES, wholeSignHouseNumber, type ChartPlanet } from "@/types/chart";

/**
 * Jaimini arudha padas (A1-A12), computed with whole-sign houses counted from
 * the Lagna (1 = Lagna sign ... 12 = the sign before it).
 *
 * Method: count from a house to its lord, then the same number of houses again
 * beyond the lord. If that lands in the house itself or in its 7th, it is
 * moved to the 10th from where it landed.
 */

export type ArudhaException = "None" | "Source House Rule" | "Opposite House Rule";

export interface LordPlacement {
  /** The house (1-12) whose lord this is. */
  house: number;
  lord: string;
  /** The house (1-12) the lord occupies. */
  lordPlacedInHouse: number;
}

export interface ArudhaInput {
  lagnaSign: string;
  lordPlacements: LordPlacement[];
}

export interface PadaCalculation {
  /** Where the count landed before the exceptions. */
  rawHouse: number;
  calculatedHouse: number;
  exceptionApplied: ArudhaException;
}

export interface PadaResult {
  /** "A1 (AL)", "A2" ... "A12 (UL)". */
  padaName: string;
  /** Traditional name, e.g. "Arudha Lagna", "Dhana Pada". */
  title: string;
  sourceHouse: number;
  lord: string;
  lordIn: number;
  rawHouse: number;
  calculatedHouse: number;
  /** Sign the pada falls in, from the Lagna sign. */
  calculatedSign: string;
  exceptionApplied: ArudhaException;
}

export interface ArudhaOutput {
  padas: PadaResult[];
}

const PADA_TITLES = [
  "Arudha Lagna",
  "Dhana Pada",
  "Vikrama Pada",
  "Matri Pada",
  "Mantra Pada",
  "Roga Pada",
  "Dara Pada",
  "Mrityu Pada",
  "Pitri Pada",
  "Rajya Pada",
  "Labha Pada",
  "Upapada Lagna",
] as const;

/** "A1 (AL)", "A2" ... "A12 (UL)". */
export function padaName(sourceHouse: number): string {
  if (sourceHouse === 1) return "A1 (AL)";
  if (sourceHouse === 12) return "A12 (UL)";
  return `A${sourceHouse}`;
}

function assertHouse(value: number, label: string): void {
  if (!Number.isInteger(value) || value < 1 || value > 12) {
    throw new RangeError(`${label} must be an integer from 1 to 12 (got ${String(value)})`);
  }
}

/**
 * The universal pada calculation for any house.
 *
 * @param sourceHouse the house the pada is for (1-12)
 * @param lordHouse the house its lord occupies (1-12)
 */
export function calculatePada(sourceHouse: number, lordHouse: number): PadaCalculation {
  assertHouse(sourceHouse, "sourceHouse");
  assertHouse(lordHouse, "lordHouse");

  // Inclusive count from the house to its lord, then the same count from the lord.
  const distance = ((lordHouse - sourceHouse + 12) % 12) + 1;
  const rawHouse = ((lordHouse + distance - 2) % 12) + 1;

  const seventhFromSource = ((sourceHouse + 5) % 12) + 1;

  if (rawHouse === sourceHouse) {
    // Landed on the house itself: take the 10th from it.
    return {
      rawHouse,
      calculatedHouse: ((sourceHouse + 8) % 12) + 1,
      exceptionApplied: "Source House Rule",
    };
  }
  if (rawHouse === seventhFromSource) {
    // Landed on its 7th: take the 10th from there, which is the 4th from the house.
    return {
      rawHouse,
      calculatedHouse: ((sourceHouse + 2) % 12) + 1,
      exceptionApplied: "Opposite House Rule",
    };
  }
  return { rawHouse, calculatedHouse: rawHouse, exceptionApplied: "None" };
}

/** Run `calculatePada` for houses 1-12 (A1-A12). Needs exactly one placement per house. */
export function calculateAllPadas(input: ArudhaInput): ArudhaOutput {
  const lagnaIndex = SIGN_NAMES.indexOf(input.lagnaSign);
  if (lagnaIndex < 0) throw new RangeError(`Unknown lagnaSign "${input.lagnaSign}"`);

  const byHouse = new Map<number, LordPlacement>();
  for (const placement of input.lordPlacements) {
    assertHouse(placement.house, "house");
    assertHouse(placement.lordPlacedInHouse, `lordPlacedInHouse for house ${placement.house}`);
    if (byHouse.has(placement.house)) {
      throw new RangeError(`Duplicate lord placement for house ${placement.house}`);
    }
    byHouse.set(placement.house, placement);
  }

  const padas: PadaResult[] = [];
  for (let house = 1; house <= 12; house += 1) {
    const placement = byHouse.get(house);
    if (!placement) throw new RangeError(`Missing lord placement for house ${house}`);

    const { rawHouse, calculatedHouse, exceptionApplied } = calculatePada(
      house,
      placement.lordPlacedInHouse,
    );
    padas.push({
      padaName: padaName(house),
      title: PADA_TITLES[house - 1],
      sourceHouse: house,
      lord: placement.lord,
      lordIn: placement.lordPlacedInHouse,
      rawHouse,
      calculatedHouse,
      calculatedSign: SIGN_NAMES[(lagnaIndex + calculatedHouse - 1) % 12],
      exceptionApplied,
    });
  }
  return { padas };
}

// ---------------------------------------------------------------------------
// Building the input from a chart
// ---------------------------------------------------------------------------

/** Sign lords by sign index; Scorpio and Aquarius have a second (node) lord in Jaimini. */
const SIGN_LORDS: readonly (readonly string[])[] = [
  ["Mars"], ["Venus"], ["Mercury"], ["Moon"], ["Sun"], ["Mercury"],
  ["Venus"], ["Mars", "Ketu"], ["Jupiter"], ["Saturn"], ["Saturn", "Rahu"], ["Jupiter"],
];

type LordPosition = Pick<ChartPlanet, "name" | "sign_index" | "degree_in_sign">;

/**
 * The lord of a sign. For Scorpio and Aquarius (same rule as the backend's
 * Chara Dasha): the lord placed in the sign itself, else the lord with more
 * conjunct grahas, else the lord at the higher degree.
 */
export function signLord(signIndex: number, planets: LordPosition[]): string {
  const byName = new Map(planets.map((planet) => [planet.name, planet]));
  const candidates = SIGN_LORDS[signIndex].filter((name) => byName.has(name));
  if (candidates.length === 0) {
    throw new Error(`No position found for the lord of ${SIGN_NAMES[signIndex]}`);
  }
  if (candidates.length === 1) return candidates[0];

  const inSign = candidates.filter((name) => byName.get(name)?.sign_index === signIndex);
  if (inSign.length === 1) return inSign[0];

  const conjunct = (name: string) => {
    const sign = byName.get(name)?.sign_index;
    return planets.filter((p) => p.name !== name && p.sign_index === sign).length;
  };
  const [first, second] = candidates;
  if (conjunct(first) !== conjunct(second)) {
    return conjunct(first) > conjunct(second) ? first : second;
  }
  return (byName.get(first)?.degree_in_sign ?? 0) >= (byName.get(second)?.degree_in_sign ?? 0)
    ? first
    : second;
}

/**
 * Lord placements for the 12 houses of a whole-sign chart. Only the grahas
 * count (pass the Ascendant and outer planets in or out, they are ignored).
 */
export function lordPlacementsFromChart(
  lagnaSignIndex: number,
  planets: LordPosition[],
): LordPlacement[] {
  const grahas = planets.filter((planet) =>
    ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu"].includes(
      planet.name,
    ),
  );
  const byName = new Map(grahas.map((planet) => [planet.name, planet]));

  return Array.from({ length: 12 }, (_, index) => {
    const lord = signLord((lagnaSignIndex + index) % 12, grahas);
    const position = byName.get(lord);
    if (!position) throw new Error(`No position found for ${lord}`);
    return {
      house: index + 1,
      lord,
      lordPlacedInHouse: wholeSignHouseNumber(position.sign_index, lagnaSignIndex),
    };
  });
}

/** The 12 padas of a chart, from the Lagna sign and the grahas' signs. */
export function arudhaPadasFromChart(
  lagnaSignIndex: number,
  planets: LordPosition[],
): ArudhaOutput {
  return calculateAllPadas({
    lagnaSign: SIGN_NAMES[lagnaSignIndex],
    lordPlacements: lordPlacementsFromChart(lagnaSignIndex, planets),
  });
}
