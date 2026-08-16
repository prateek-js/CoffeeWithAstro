/**
 * Chart data types for the frontend.
 *
 * These mirror the shapes produced by `backend/app/services/chart_service.py`
 * (see `backend/app/schemas/chart.py`'s `ChartResponse` and the module
 * docstrings in `backend/app/astro/{ephemeris,vedic,kp}.py`), plus one
 * frontend-only derived field (`ChartPlanet.house_number`) that the backend
 * does not compute directly — see the note below.
 */

// ---------------------------------------------------------------------------
// Planets
// ---------------------------------------------------------------------------

/** A single body's position exactly as returned by the FastAPI chart API. */
export interface RawChartPlanet {
  planet_id: number;
  name: string;
  longitude: number;
  sign_index: number;
  sign_name: string;
  degree_in_sign: number;
  nakshatra_index: number;
  nakshatra_name: string;
  pada: number;
  retrograde: boolean;
  speed: number;
}

/**
 * A planet augmented with its natal house number.
 *
 * The backend's `planets` array (`ChartResponse.planets`) does not carry a
 * `house_number` field — `chalit`'s `natal_house` is the closest backend
 * equivalent, keyed by planet name rather than embedded on each planet dict.
 * `attachHouseNumbers` (below) derives it directly from each planet's
 * `sign_index` relative to the Ascendant's sign, using the same Whole Sign
 * convention `backend/app/astro/vedic.py::compute_chalit_chart` already uses
 * for `natal_house` (`((planet_sign - asc_sign) % 12) + 1`), so this stays
 * consistent with the backend's own house-numbering rule without requiring
 * any backend change.
 */
export interface ChartPlanet extends RawChartPlanet {
  house_number: number; // 1-12
}

// ---------------------------------------------------------------------------
// House cusps
// ---------------------------------------------------------------------------

export interface HouseCusps {
  cusps: number[]; // 12 cusp longitudes, house 1 = index 0
  ascendant: number;
  mc: number;
  house_system: string;
  fallback: boolean;
}

// ---------------------------------------------------------------------------
// Dashas (Vimshottari)
// ---------------------------------------------------------------------------

export interface DashaNode {
  lord: string;
  start_date: string; // ISO date, e.g. "2024-01-15"
  end_date: string;
  antardashas?: DashaNode[];
  pratyantars?: DashaNode[];
  suksmas?: DashaNode[];
  pranas?: DashaNode[];
}

export interface DashaTree {
  dashas: DashaNode[];
}

// ---------------------------------------------------------------------------
// KP (Krishnamurti Paddhati)
// ---------------------------------------------------------------------------

export interface KPCusp {
  cusp_number: number; // 1-12
  cusp_longitude: number;
  star_lord: string;
  sub_lord: string;
  sub_sub_lord: string;
}

export interface KPPlanetSublord {
  planet: string;
  longitude: number;
  star_lord: string;
  sub_lord: string;
  sub_sub_lord: string;
}

// ---------------------------------------------------------------------------
// Chalit
// ---------------------------------------------------------------------------

export interface ChalitEntry {
  planet: string;
  natal_house: number;
  chalit_house: number;
}

// ---------------------------------------------------------------------------
// House system + top-level chart data
// ---------------------------------------------------------------------------

export type HouseSystem = "P" | "W";

/** Raw shape returned by `GET /api/chart/[id]` (a pass-through of FastAPI's `ChartResponse`). */
export interface RawChartData {
  kundli_id: string;
  house_system: string;
  planets: RawChartPlanet[];
  house_cusps: HouseCusps;
  divisional_charts: Record<string, RawChartPlanet[]>;
  dashas: DashaTree;
  kp_cusps: KPCusp[];
  kp_planet_sublords: KPPlanetSublord[];
  kp_significators: Record<string, string[]>;
  chalit: ChalitEntry[];
  transit_planets?: RawChartPlanet[] | null;
  warning?: string | null;
  actual_house_system?: string | null;
}

/** Normalised chart data used throughout the frontend: `planets` carries `house_number`. */
export interface ChartData extends Omit<RawChartData, "planets"> {
  planets: ChartPlanet[];
}

// ---------------------------------------------------------------------------
// Display constants
// ---------------------------------------------------------------------------

/** Zodiac sign names, index 0-11 starting from Aries — mirrors `backend/app/astro/constants.py::SIGN_NAMES`. */
export const SIGN_NAMES: readonly string[] = [
  "Aries",
  "Taurus",
  "Gemini",
  "Cancer",
  "Leo",
  "Virgo",
  "Libra",
  "Scorpio",
  "Sagittarius",
  "Capricorn",
  "Aquarius",
  "Pisces",
];

/** Standard 2-letter Vedic astrology abbreviations, used as compact chart labels. */
export const PLANET_ABBREVIATIONS: Readonly<Record<string, string>> = {
  Sun: "Su",
  Moon: "Mo",
  Mercury: "Me",
  Venus: "Ve",
  Mars: "Ma",
  Jupiter: "Ju",
  Saturn: "Sa",
  Rahu: "Ra",
  Ketu: "Ke",
  Uranus: "Ur",
  Neptune: "Ne",
  Pluto: "Pl",
  Ascendant: "As",
};

export function planetAbbreviation(name: string): string {
  return PLANET_ABBREVIATIONS[name] ?? name.slice(0, 2);
}

// ---------------------------------------------------------------------------
// Derivation helpers
// ---------------------------------------------------------------------------

/**
 * Whole Sign house number of `signIndex` relative to `ascendantSignIndex`,
 * 1-12. Mirrors `backend/app/astro/vedic.py::compute_chalit_chart`'s
 * `natal_house` formula exactly, translated to JS's non-Python modulo.
 */
export function wholeSignHouseNumber(
  signIndex: number,
  ascendantSignIndex: number,
): number {
  const diff = ((signIndex - ascendantSignIndex) % 12 + 12) % 12;
  return diff + 1;
}

/**
 * Attach a derived `house_number` to each raw planet, using the Ascendant's
 * sign (from `houseCusps.ascendant`) as house 1's sign — see `ChartPlanet`'s
 * doc comment for why this isn't already present on the backend response.
 */
export function attachHouseNumbers(
  planets: RawChartPlanet[],
  houseCusps: HouseCusps,
): ChartPlanet[] {
  const ascendantSignIndex = Math.floor(houseCusps.ascendant / 30) % 12;
  return planets.map((planet) => ({
    ...planet,
    house_number: wholeSignHouseNumber(planet.sign_index, ascendantSignIndex),
  }));
}

/** Convert a raw `/api/chart/[id]` response into frontend-ready `ChartData`. */
export function toChartData(raw: RawChartData): ChartData {
  return {
    ...raw,
    planets: attachHouseNumbers(raw.planets, raw.house_cusps),
  };
}
