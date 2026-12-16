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

/** The seven Jaimini chara karakas, in descending order of degree in sign. */
export type CharaKarakaRole =
  | "Atmakaraka"
  | "Amatyakaraka"
  | "Bhratrikaraka"
  | "Matrikaraka"
  | "Putrakaraka"
  | "Gnatikaraka"
  | "Darakaraka";

export const CHARA_KARAKA_ABBR: Readonly<Record<CharaKarakaRole, string>> = {
  Atmakaraka: "AK",
  Amatyakaraka: "AmK",
  Bhratrikaraka: "BK",
  Matrikaraka: "MK",
  Putrakaraka: "PK",
  Gnatikaraka: "GK",
  Darakaraka: "DK",
};

export interface PlanetPrecision {
  degree: boolean;
  house: boolean;
  nakshatra: boolean;
  approximateDegree: boolean;
}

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
  dignity?: string;
  is_combust?: boolean;
  /** The API only sends AK/AmK here; the Jaimini views set all seven roles. */
  chara_karaka?: CharaKarakaRole | null;
  /** Set by Practice charts to distinguish stated data from renderer-only layout values. */
  precision?: PlanetPrecision;
}

/**
 * A planet augmented with its natal house number.
 *
 * The backend's `planets` array (`ChartResponse.planets`) does not carry a
 * `house_number` field directly — `attachHouseNumbers` (below) joins each
 * planet against `ChartResponse.chalit` (keyed by planet name) to pull in
 * its `natal_house`.
 *
 * This *must* come from `chalit`, not be re-derived on the frontend from
 * `house_cusps.ascendant`: `backend/app/services/chart_service.py` populates
 * `house_cusps` from a **tropical** `get_house_cusps()` call, while every
 * planet's `sign_index` in the same response is **sidereal** (Lahiri).
 * Comparing a tropical Ascendant sign against sidereal planet signs shifts
 * the derived house by one for most real charts. `chalit[].natal_house` is
 * computed backend-side by `compute_chalit_chart`, which is coordinate-
 * consistent (sidereal Ascendant + sidereal planets throughout), so joining
 * on it sidesteps the mismatch entirely.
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
  /** Extra label shown beside the level name (e.g. "Cycle 2" for Chara dasha). */
  note?: string;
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
// Jaimini — mirrors backend `app/astro/jaimini.py::compute_jaimini`
// ---------------------------------------------------------------------------

export interface JaiminiKaraka {
  role: CharaKarakaRole;
  abbr: string;
  planet: string;
  sign_index: number;
  sign_name: string;
  degree_in_sign: number;
  signifies: string;
  /** Signs this karaka's sign aspects (rashi drishti). */
  aspects_signs: number[];
  /** Planets in those signs; "Ascendant" is the Lagna. */
  aspects_planets: string[];
}

export interface JaiminiDrishtiPlanet {
  name: string;
  sign_index: number;
  sign_name: string;
  aspects_signs: number[];
  aspects_planets: string[];
}

export interface JaiminiKarakamsa {
  sign_index: number;
  sign_name: string;
  /** Grahas whose Navamsa sign is the Karakamsa. */
  planets: string[];
}

export interface CharaDashaAntardasha {
  sign_index: number;
  sign: string;
  start_date: string;
  end_date: string;
}

export interface CharaDashaMahadasha extends CharaDashaAntardasha {
  /** 1 or 2 (the second cycle runs 12 minus the first-cycle years). */
  cycle: number;
  years: number;
  antardashas: CharaDashaAntardasha[];
}

export interface CharaDasha {
  direction: "forward" | "reverse";
  dashas: CharaDashaMahadasha[];
}

export interface JaiminiData {
  karaka_scheme: number;
  lagna_sign_index: number;
  lagna_sign_name: string;
  karakas: JaiminiKaraka[];
  rashi_drishti: {
    /** For each sign 0-11, the three signs it aspects. */
    sign_aspects: number[][];
    planets: JaiminiDrishtiPlanet[];
  };
  karakamsa: JaiminiKarakamsa | null;
  chara_dasha: CharaDasha;
}

// ---------------------------------------------------------------------------
// Saturn periods (Sade Sati / Dhaiya) — mirrors backend `compute_saturn_periods`
// ---------------------------------------------------------------------------

export interface SaturnRemedy {
  brew_method: string;
  bean_origin: string;
  mineral_note: string;
}

export interface SaturnPhase {
  phase_key: string;
  phase: string;
  /** 1/2/3 for Sade Sati (rising/peak/setting); 1 for Dhaiya. */
  phase_number: number;
  house_from_moon: number;
  /** 1 (Dhaiya) .. 3 (peak Sade Sati). */
  severity: number;
  saturn_sign: string;
  /** ISO date Saturn enters this sign. */
  start_date: string;
  /** ISO date Saturn leaves (exclusive). */
  end_date: string;
  narrative: string;
  remedy: SaturnRemedy | null;
}

export interface SadeSatiCycle {
  cycle_number: number;
  start_date: string;
  end_date: string;
  phases: SaturnPhase[];
}

export interface DhaiyaWindow extends SaturnPhase {
  /** Exact [start, end) pairs; more than one when Saturn dips back while retrograde. */
  segments: [string, string][];
}

export interface SaturnPeriods {
  moon_sign: string;
  sade_sati: SadeSatiCycle[];
  dhaiya: DhaiyaWindow[];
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
  /** IANA timezone used to interpret the civil birth/moment time; null for LMT fallback. */
  birth_timezone?: string | null;
  planets: RawChartPlanet[];
  house_cusps: HouseCusps;
  divisional_charts: Record<string, RawChartPlanet[]>;
  dashas: DashaTree;
  kp_cusps: KPCusp[];
  kp_planet_sublords: KPPlanetSublord[];
  kp_significators: Record<string, string[]>;
  chalit: ChalitEntry[];
  saturn_periods?: SaturnPeriods | null;
  jaimini?: JaiminiData | null;
  transit_planets?: RawChartPlanet[] | null;
  warning?: string | null;
  actual_house_system?: string | null;
}

/** Normalised chart data used throughout the frontend: `planets` carries `house_number`. */
export interface ChartData extends Omit<RawChartData, "planets"> {
  planets: ChartPlanet[];
}

// ---------------------------------------------------------------------------
// Divisional charts (varga)
// ---------------------------------------------------------------------------

/** The 15 varga chart names the backend computes, in display order. */
export const DIVISIONAL_CHART_NAMES: readonly { id: string; label: string }[] = [
  { id: "D1", label: "D1 Rasi" },
  { id: "D2", label: "D2 Hora" },
  { id: "D3", label: "D3 Drekkana" },
  { id: "D4", label: "D4 Chaturthamsa" },
  { id: "D7", label: "D7 Saptamsa" },
  { id: "D9", label: "D9 Navamsa" },
  { id: "D10", label: "D10 Dasamsa" },
  { id: "D12", label: "D12 Dwadasamsa" },
  { id: "D16", label: "D16 Shodasamsa" },
  { id: "D20", label: "D20 Vimsamsa" },
  { id: "D24", label: "D24 Chaturvimsamsa" },
  { id: "D30", label: "D30 Trimsamsa" },
  { id: "D40", label: "D40 Khavedamsa" },
  { id: "D45", label: "D45 Akshavedamsa" },
  { id: "D60", label: "D60 Shashtiamsa" },
];

/**
 * Planets of one divisional chart augmented with house numbers derived from
 * that chart's own Ascendant.  Divisional entries carry no `chalit` join, so
 * the house number is the whole-sign position relative to the varga
 * Ascendant — the standard way North/South Indian chart renderers place
 * planets in varga charts.
 */
export interface DivisionalChartPlanet extends RawChartPlanet {
  house_number: number;
}

/**
 * Attach whole-sign house numbers to a divisional chart's planet list,
 * relative to that chart's own Ascendant entry.  Returns null when the chart
 * is missing or has no Ascendant (older cached payloads).
 */
export function divisionalChartPlanets(
  chart: RawChartPlanet[] | undefined,
): DivisionalChartPlanet[] | null {
  if (!chart || chart.length === 0) return null;
  const asc = chart.find((p) => p.name === "Ascendant");
  if (!asc) return null;
  const ascSign = asc.sign_index;
  return chart.map((planet) => ({
    ...planet,
    house_number: (((planet.sign_index - ascSign) % 12) + 12) % 12 + 1,
  }));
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
 *
 * Exported for testing/documentation purposes only — `attachHouseNumbers`
 * (below) does NOT use this to derive `house_number` for real chart data,
 * because doing so would require an Ascendant sign index computed from the
 * same (sidereal) coordinate system as `signIndex`, and `HouseCusps` (as
 * returned by the backend's chart API) is tropical. See `ChartPlanet`'s doc
 * comment.
 */
export function wholeSignHouseNumber(
  signIndex: number,
  ascendantSignIndex: number,
): number {
  const diff = ((signIndex - ascendantSignIndex) % 12 + 12) % 12;
  return diff + 1;
}

/**
 * Attach each raw planet's `house_number` by joining against `chalit`
 * (`ChartResponse.chalit`), keyed by planet name, rather than re-deriving it
 * from `house_cusps.ascendant` — see `ChartPlanet`'s doc comment for why.
 *
 * Throws if a planet has no matching `chalit` entry: the backend always
 * builds `chalit` from the same planet list (including "Ascendant") that
 * populates `planets`, so a missing entry indicates a real data problem
 * rather than an expected case to silently paper over.
 */
export function attachHouseNumbers(
  planets: RawChartPlanet[],
  chalit: ChalitEntry[],
): ChartPlanet[] {
  const natalHouseByPlanet = new Map(
    chalit.map((entry) => [entry.planet, entry.natal_house]),
  );
  return planets.map((planet) => {
    const houseNumber = natalHouseByPlanet.get(planet.name);
    if (houseNumber === undefined) {
      throw new Error(
        `attachHouseNumbers: no chalit entry found for planet "${planet.name}"`,
      );
    }
    return { ...planet, house_number: houseNumber };
  });
}

/** Convert a raw `/api/chart/[id]` response into frontend-ready `ChartData`. */
export function toChartData(raw: RawChartData): ChartData {
  return {
    ...raw,
    planets: attachHouseNumbers(raw.planets, raw.chalit),
  };
}

// ---------------------------------------------------------------------------
// Transits (TASK-034)
// ---------------------------------------------------------------------------

/**
 * Transit planets augmented with their house placement relative to the
 * kundli's **natal** chart — the only join that gives a "where does today's
 * Saturn fall in *my* chart" answer.
 */
export interface TransitChartPlanet extends RawChartPlanet {
  house_number: number; // 1-12, whole-sign vs. the natal Ascendant
}

/**
 * Attach whole-sign house numbers to `chart.transit_planets`, relative to
 * the **natal Ascendant's sidereal sign** — the same whole-sign convention
 * `divisionalChartPlanets` uses for varga charts (which also carry no
 * `chalit` join), anchored to this chart's own Ascendant.
 *
 * The anchor must be the natal `planets` array's "Ascendant" entry, NOT
 * `house_cusps.ascendant`: per the `ChartPlanet` doc comment the cusps are
 * **tropical** while every planet `sign_index` (natal and transit alike) is
 * **sidereal** (Lahiri), so deriving from the cusp would shift most charts
 * by a house.
 *
 * Returns null when the chart carries no transit data (the field is absent
 * for natal-only responses) or no natal Ascendant entry — both are expected
 * for older cached payloads, so callers render no overlay rather than
 * throwing.
 */
export function transitChartPlanets(
  chart: Pick<RawChartData, "planets" | "transit_planets">,
): TransitChartPlanet[] | null {
  const transits = chart.transit_planets;
  if (!transits || transits.length === 0) return null;
  const asc = chart.planets.find((p) => p.name === "Ascendant");
  if (!asc) return null;
  return transits.map((planet) => ({
    ...planet,
    house_number: wholeSignHouseNumber(planet.sign_index, asc.sign_index),
  }));
}
