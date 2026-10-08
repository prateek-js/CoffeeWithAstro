// Verbatim copy of frontend/lib/transit-lenses.ts - keep in sync.
/**
 * Dual-lens (Lagna / Moon) transit analytics.
 *
 * Pure functions only: the transit simulator calls `computeTransitAnalytics`
 * on every animation tick, so nothing here touches the network or React.
 * The backend (`GET /transit-snapshot/{kundli_id}`) implements the same
 * tables; keep both in sync.
 *
 * Sign indices are 0-based (0 = Aries) everywhere in this module, matching
 * the chart data and the client engine. The backend contract uses 1-based
 * sign ids; `lib/transit-snapshot.ts` converts at that boundary only.
 */

import type { PlanetaryPosition } from "@/lib/moon-transit-engine";
import type { ChartData, DashaNode, DashaTree } from "@/types/chart";

export type TransitLens = "lagna" | "moon";

export const TRANSIT_PLANET_KEYS = [
  "sun",
  "moon",
  "mars",
  "mercury",
  "jupiter",
  "venus",
  "saturn",
  "rahu",
  "ketu",
] as const;
export type TransitPlanetKey = (typeof TRANSIT_PLANET_KEYS)[number];

/** The seven grahas that have a Bhinnashtakavarga chart (nodes have none). */
export const BAV_PLANET_KEYS = [
  "sun",
  "moon",
  "mars",
  "mercury",
  "jupiter",
  "venus",
  "saturn",
] as const;
export type BavPlanetKey = (typeof BAV_PLANET_KEYS)[number];

type BavContributor = BavPlanetKey | "lagna";

// ---------------------------------------------------------------------------
// House offsets
// ---------------------------------------------------------------------------

/** 1-12 house of `transitSign` counted from `lagnaSign` (any consistent sign base). */
export function getHouseFromLagna(transitSign: number, lagnaSign: number): number {
  return ((transitSign - lagnaSign + 12) % 12) + 1;
}

/** 1-12 house of `transitSign` counted from `moonSign` (any consistent sign base). */
export function getHouseFromMoon(transitSign: number, moonSign: number): number {
  return ((transitSign - moonSign + 12) % 12) + 1;
}

// ---------------------------------------------------------------------------
// Gochara favorability
// ---------------------------------------------------------------------------

/**
 * Houses (counted from the reference point) in which each graha's transit is
 * classically favorable. ASSUMPTION: the same set is applied to both lenses;
 * classical Gochara is stated from the Moon, and the Lagna lens reuses it so
 * the two lenses are directly comparable.
 */
export const FAVORABLE_HOUSES: Readonly<Record<TransitPlanetKey, readonly number[]>> = {
  sun: [3, 6, 10, 11],
  moon: [1, 3, 6, 7, 10, 11],
  mars: [3, 6, 11],
  mercury: [2, 4, 6, 8, 10, 11],
  jupiter: [2, 5, 7, 9, 11],
  venus: [1, 2, 3, 4, 5, 8, 9, 11, 12],
  saturn: [3, 6, 11],
  rahu: [3, 6, 10, 11],
  ketu: [3, 6, 11],
};

export function isFavorableHouse(planet: TransitPlanetKey, house: number): boolean {
  return FAVORABLE_HOUSES[planet].includes(house);
}

// ---------------------------------------------------------------------------
// Vedha (obstruction), counted from the natal Moon only
// ---------------------------------------------------------------------------

/** favorable house -> the house whose occupant obstructs it. */
export const VEDHA_HOUSES: Readonly<
  Partial<Record<TransitPlanetKey, Readonly<Record<number, number>>>>
> = {
  sun: { 3: 9, 6: 12, 10: 4, 11: 5 },
  moon: { 1: 5, 3: 9, 6: 12, 7: 2, 10: 4, 11: 8 },
  mars: { 3: 12, 6: 9, 11: 5 },
  mercury: { 2: 5, 4: 3, 6: 9, 8: 1, 10: 7, 11: 12 },
  jupiter: { 2: 12, 5: 4, 7: 3, 9: 10, 11: 8 },
  venus: { 1: 8, 2: 7, 3: 1, 4: 10, 5: 9, 8: 5, 9: 11, 11: 6, 12: 6 },
  saturn: { 3: 12, 6: 9, 11: 5 },
};

/** Pairs that never obstruct each other (father/son, mother/Mercury). */
const VEDHA_EXEMPT_PAIRS: readonly (readonly [TransitPlanetKey, TransitPlanetKey])[] = [
  ["sun", "saturn"],
  ["moon", "mercury"],
];

function isVedhaExempt(a: TransitPlanetKey, b: TransitPlanetKey): boolean {
  return VEDHA_EXEMPT_PAIRS.some(
    ([x, y]) => (a === x && b === y) || (a === y && b === x),
  );
}

export interface VedhaResult {
  isBlocked: boolean;
  vedhaHouse: number | null;
  blockedBy: TransitPlanetKey[];
}

/**
 * Whether `planet`, transiting a favorable house from the Moon, is
 * obstructed by another transiting planet in its Vedha house.
 *
 * ASSUMPTION: every other transiting body (nodes included) can obstruct;
 * Rahu/Ketu themselves have no Vedha table and are never blocked.
 */
export function checkVedha(
  planet: TransitPlanetKey,
  housesFromMoon: Readonly<Record<TransitPlanetKey, number>>,
): VedhaResult {
  const table = VEDHA_HOUSES[planet];
  const house = housesFromMoon[planet];
  const vedhaHouse = table?.[house];
  if (vedhaHouse === undefined) {
    return { isBlocked: false, vedhaHouse: null, blockedBy: [] };
  }
  const blockedBy = TRANSIT_PLANET_KEYS.filter(
    (other) =>
      other !== planet &&
      housesFromMoon[other] === vedhaHouse &&
      !isVedhaExempt(planet, other),
  );
  return { isBlocked: blockedBy.length > 0, vedhaHouse, blockedBy };
}

// ---------------------------------------------------------------------------
// Ashtakavarga (Bhinnashtakavarga)
// ---------------------------------------------------------------------------

/**
 * BAV[planet][contributor] = houses (counted from the contributor's natal
 * sign) in which the contributor gives `planet` a benefic point.
 */
export const BAV_BENEFIC_HOUSES: Readonly<
  Record<BavPlanetKey, Readonly<Record<BavContributor, readonly number[]>>>
> = {
  sun: {
    sun: [1, 2, 4, 7, 8, 9, 10, 11],
    moon: [3, 6, 10, 11],
    mars: [1, 2, 4, 7, 8, 9, 10, 11],
    mercury: [3, 5, 6, 9, 10, 11, 12],
    jupiter: [5, 6, 9, 11],
    venus: [6, 7, 12],
    saturn: [1, 2, 4, 7, 8, 9, 10, 11],
    lagna: [3, 4, 6, 10, 11, 12],
  },
  moon: {
    sun: [3, 6, 7, 8, 10, 11],
    moon: [1, 3, 6, 7, 10, 11],
    mars: [2, 3, 5, 6, 9, 10, 11],
    mercury: [1, 3, 4, 5, 7, 8, 10, 11],
    jupiter: [1, 4, 7, 8, 10, 11, 12],
    venus: [3, 4, 5, 7, 9, 10, 11],
    saturn: [3, 5, 6, 11],
    lagna: [3, 6, 10, 11],
  },
  mars: {
    sun: [3, 5, 6, 10, 11],
    moon: [3, 6, 11],
    mars: [1, 2, 4, 7, 8, 10, 11],
    mercury: [3, 5, 6, 11],
    jupiter: [6, 10, 11, 12],
    venus: [6, 8, 11, 12],
    saturn: [1, 4, 7, 8, 9, 10, 11],
    lagna: [1, 3, 6, 10, 11],
  },
  mercury: {
    sun: [5, 6, 9, 11, 12],
    moon: [2, 4, 6, 8, 10, 11],
    mars: [1, 2, 4, 7, 8, 9, 10, 11],
    mercury: [1, 3, 5, 6, 9, 10, 11, 12],
    jupiter: [6, 8, 11, 12],
    venus: [1, 2, 3, 4, 5, 8, 9, 11],
    saturn: [1, 2, 4, 7, 8, 9, 10, 11],
    lagna: [1, 2, 4, 6, 8, 10, 11],
  },
  jupiter: {
    sun: [1, 2, 3, 4, 7, 8, 9, 10, 11],
    moon: [2, 5, 7, 9, 11],
    mars: [1, 2, 4, 7, 8, 10, 11],
    mercury: [1, 2, 4, 5, 6, 9, 10, 11],
    jupiter: [1, 2, 3, 4, 7, 8, 10, 11],
    venus: [2, 5, 6, 9, 10, 11],
    saturn: [3, 5, 6, 12],
    lagna: [1, 2, 4, 5, 6, 7, 9, 10, 11],
  },
  venus: {
    sun: [8, 11, 12],
    moon: [1, 2, 3, 4, 5, 8, 9, 11, 12],
    mars: [3, 5, 6, 9, 11, 12],
    mercury: [3, 5, 6, 9, 11],
    jupiter: [5, 8, 9, 10, 11],
    venus: [1, 2, 3, 4, 5, 8, 9, 10, 11],
    saturn: [3, 4, 5, 8, 9, 10, 11],
    lagna: [1, 2, 3, 4, 5, 8, 9, 11],
  },
  saturn: {
    sun: [1, 2, 4, 7, 8, 10, 11],
    moon: [3, 6, 11],
    mars: [3, 5, 6, 10, 11, 12],
    mercury: [6, 8, 9, 10, 11, 12],
    jupiter: [5, 6, 11, 12],
    venus: [6, 11, 12],
    saturn: [3, 5, 6, 11],
    lagna: [1, 3, 4, 6, 10, 11],
  },
};

/** Natal sign (0-based) of each BAV contributor. */
export type NatalSigns = Readonly<Record<BavContributor, number>>;

const BAV_CONTRIBUTORS: readonly BavContributor[] = [...BAV_PLANET_KEYS, "lagna"];

/** Benefic points (0-8) `planet` carries when transiting `sign`. */
export function bavScore(natal: NatalSigns, planet: BavPlanetKey, sign: number): number {
  let score = 0;
  for (const contributor of BAV_CONTRIBUTORS) {
    const house = getHouseFromLagna(sign, natal[contributor]);
    if (BAV_BENEFIC_HOUSES[planet][contributor].includes(house)) score += 1;
  }
  return score;
}

/** Full BAV grid: points per sign (index 0-11) for each of the seven planets. */
export function computeNatalBav(natal: NatalSigns): Record<BavPlanetKey, number[]> {
  const grid = {} as Record<BavPlanetKey, number[]>;
  for (const planet of BAV_PLANET_KEYS) {
    grid[planet] = Array.from({ length: 12 }, (_, sign) => bavScore(natal, planet, sign));
  }
  return grid;
}

// ---------------------------------------------------------------------------
// Natal baselines (from the chart already held by the page)
// ---------------------------------------------------------------------------

export interface NatalBaselines {
  lagnaSignIndex: number;
  moonSignIndex: number;
  /** Null when the chart lacks a natal planet needed for Ashtakavarga. */
  natalSigns: NatalSigns | null;
}

const NATAL_NAME_TO_KEY: Readonly<Record<string, BavContributor>> = {
  Sun: "sun",
  Moon: "moon",
  Mars: "mars",
  Mercury: "mercury",
  Jupiter: "jupiter",
  Venus: "venus",
  Saturn: "saturn",
  Ascendant: "lagna",
};

export function extractNatalBaselines(chart: ChartData | null | undefined): NatalBaselines {
  const found: Partial<Record<BavContributor, number>> = {};
  for (const planet of chart?.planets ?? []) {
    const key = NATAL_NAME_TO_KEY[planet.name];
    if (key) found[key] = planet.sign_index;
  }

  const lagna =
    found.lagna ??
    (chart?.house_cusps?.ascendant !== undefined
      ? Math.floor(chart.house_cusps.ascendant / 30)
      : 0);
  const moon = found.moon ?? 1;

  const complete = BAV_PLANET_KEYS.every((key) => found[key] !== undefined);
  const natalSigns: NatalSigns | null = complete
    ? ({ ...found, lagna } as NatalSigns)
    : null;

  return { lagnaSignIndex: lagna, moonSignIndex: moon, natalSigns };
}

// ---------------------------------------------------------------------------
// Vimshottari lords
// ---------------------------------------------------------------------------

export interface ActiveDashaLords {
  maha: TransitPlanetKey | null;
  antar: TransitPlanetKey | null;
}

function lordKey(lord: string | undefined): TransitPlanetKey | null {
  if (!lord) return null;
  const key = lord.toLowerCase();
  return (TRANSIT_PLANET_KEYS as readonly string[]).includes(key)
    ? (key as TransitPlanetKey)
    : null;
}

function activeNode(nodes: DashaNode[] | undefined, atMs: number): DashaNode | null {
  for (const node of nodes ?? []) {
    const start = Date.parse(node.start_date);
    const end = Date.parse(node.end_date);
    if (!Number.isNaN(start) && !Number.isNaN(end) && start <= atMs && atMs < end) {
      return node;
    }
  }
  return null;
}

/** Maha and Antar Dasha lords running at `at` (null when outside the computed span). */
export function getActiveDashaLords(
  dashas: DashaTree | undefined,
  at: Date,
): ActiveDashaLords {
  const atMs = at.getTime();
  const maha = activeNode(dashas?.dashas, atMs);
  const antar = activeNode(maha?.antardashas, atMs);
  return { maha: lordKey(maha?.lord), antar: lordKey(antar?.lord) };
}

// ---------------------------------------------------------------------------
// Conflict resolution
// ---------------------------------------------------------------------------

export type TransitConflict = "bittersweet" | "resilience";

/**
 * Favorable Lagna + unfavorable Moon -> bittersweet (external success,
 * internal pressure); unfavorable Lagna + favorable Moon -> resilience
 * (material challenge, mental peace); otherwise the lenses agree.
 */
export function classifyConflict(
  lagnaFavorable: boolean,
  moonFavorable: boolean,
): TransitConflict | null {
  if (lagnaFavorable && !moonFavorable) return "bittersweet";
  if (!lagnaFavorable && moonFavorable) return "resilience";
  return null;
}

// ---------------------------------------------------------------------------
// Combined per-planet analytics
// ---------------------------------------------------------------------------

export type DashaRole = "maha" | "antar";

export interface TransitPlanetAnalytics {
  key: TransitPlanetKey;
  name: string;
  signIndex: number;
  longitude: number;
  degreeInSign: number;
  isRetrograde: boolean;
  houseFromLagna: number;
  houseFromMoon: number;
  bavScore: number | null;
  vedha: VedhaResult;
  dashaRole: DashaRole | null;
  interpretation: {
    lagnaFavorable: boolean;
    moonFavorable: boolean;
    conflict: TransitConflict | null;
  };
}

export interface TransitAnalytics {
  baselines: NatalBaselines;
  dasha: ActiveDashaLords;
  transits: Record<TransitPlanetKey, TransitPlanetAnalytics>;
}

export function planetKey(name: string): TransitPlanetKey | null {
  const key = name.toLowerCase();
  return (TRANSIT_PLANET_KEYS as readonly string[]).includes(key)
    ? (key as TransitPlanetKey)
    : null;
}

/**
 * Per-planet dual-lens analytics for one instant. `positions` is the engine's
 * (or the merged snapshot's) nine grahas; their own `houseNumber` is ignored
 * because it is relative to whichever lens the engine was last asked for.
 */
export function computeTransitAnalytics(
  positions: readonly PlanetaryPosition[],
  chart: ChartData | null | undefined,
  at: Date,
): TransitAnalytics {
  const baselines = extractNatalBaselines(chart);
  const dasha = getActiveDashaLords(chart?.dashas, at);

  const byKey = {} as Record<TransitPlanetKey, PlanetaryPosition>;
  for (const position of positions) {
    const key = planetKey(position.name);
    if (key) byKey[key] = position;
  }

  const housesFromMoon = {} as Record<TransitPlanetKey, number>;
  for (const key of TRANSIT_PLANET_KEYS) {
    housesFromMoon[key] = getHouseFromMoon(byKey[key].signIndex, baselines.moonSignIndex);
  }

  const transits = {} as Record<TransitPlanetKey, TransitPlanetAnalytics>;
  for (const key of TRANSIT_PLANET_KEYS) {
    const p = byKey[key];
    const houseFromLagna = getHouseFromLagna(p.signIndex, baselines.lagnaSignIndex);
    const houseFromMoon = housesFromMoon[key];
    const lagnaFavorable = isFavorableHouse(key, houseFromLagna);
    const moonFavorable = isFavorableHouse(key, houseFromMoon);
    const isBavPlanet = (BAV_PLANET_KEYS as readonly string[]).includes(key);

    transits[key] = {
      key,
      name: p.name,
      signIndex: p.signIndex,
      longitude: p.longitude,
      degreeInSign: p.degreeInSign,
      isRetrograde: p.isRetrograde,
      houseFromLagna,
      houseFromMoon,
      bavScore:
        isBavPlanet && baselines.natalSigns
          ? bavScore(baselines.natalSigns, key as BavPlanetKey, p.signIndex)
          : null,
      vedha: checkVedha(key, housesFromMoon),
      dashaRole: dasha.maha === key ? "maha" : dasha.antar === key ? "antar" : null,
      interpretation: {
        lagnaFavorable,
        moonFavorable,
        conflict: classifyConflict(lagnaFavorable, moonFavorable),
      },
    };
  }

  return { baselines, dasha, transits };
}
