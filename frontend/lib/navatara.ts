/**
 * Navatara Chakra (9-star) engine.
 *
 * Pure, dependency-free functions: no fetch, no DOM, no imports. Everything
 * here is deterministic on its inputs so it can be unit-tested exhaustively
 * (lib/navatara.test.ts). Adapting a `ChartData` into these inputs lives in
 * `lib/navatara-chart.ts`.
 *
 * Nakshatra ids are 1-27 throughout (Ashwini = 1). The backend's
 * `nakshatra_index` is 0-26; convert with `nakshatraIdFromIndex`.
 */

export const NAKSHATRAS = [
  { id: 1, name: "Ashwini", lord: "Ketu" },
  { id: 2, name: "Bharani", lord: "Venus" },
  { id: 3, name: "Krittika", lord: "Sun" },
  { id: 4, name: "Rohini", lord: "Moon" },
  { id: 5, name: "Mrigashira", lord: "Mars" },
  { id: 6, name: "Ardra", lord: "Rahu" },
  { id: 7, name: "Punarvasu", lord: "Jupiter" },
  { id: 8, name: "Pushya", lord: "Saturn" },
  { id: 9, name: "Ashlesha", lord: "Mercury" },
  { id: 10, name: "Magha", lord: "Ketu" },
  { id: 11, name: "Purva Phalguni", lord: "Venus" },
  { id: 12, name: "Uttara Phalguni", lord: "Sun" },
  { id: 13, name: "Hasta", lord: "Moon" },
  { id: 14, name: "Chitra", lord: "Mars" },
  { id: 15, name: "Swati", lord: "Rahu" },
  { id: 16, name: "Vishakha", lord: "Jupiter" },
  { id: 17, name: "Anuradha", lord: "Saturn" },
  { id: 18, name: "Jyeshtha", lord: "Mercury" },
  { id: 19, name: "Mula", lord: "Ketu" },
  { id: 20, name: "Purva Ashadha", lord: "Venus" },
  { id: 21, name: "Uttara Ashadha", lord: "Sun" },
  { id: 22, name: "Shravana", lord: "Moon" },
  // Spelled "Dhanishtha" (not the spec's "Dhanishta") to match the backend's
  // NAKSHATRA_NAMES and every other nakshatra list in the app.
  { id: 23, name: "Dhanishtha", lord: "Mars" },
  { id: 24, name: "Shatabhisha", lord: "Rahu" },
  { id: 25, name: "Purva Bhadrapada", lord: "Jupiter" },
  { id: 26, name: "Uttara Bhadrapada", lord: "Saturn" },
  { id: 27, name: "Revati", lord: "Mercury" },
] as const;

export type TaraType = "BENEFIC" | "MALEFIC" | "NEUTRAL";
export type TaraSeverity = "SAFE" | "MILD_CAUTION" | "WARNING" | "CRITICAL";

export interface TaraDefinition {
  index: number;
  name: string;
  type: TaraType;
  severityLevel: TaraSeverity;
  defaultLabel: string;
  description: string;
  actionAdvice: string;
}

export const TARA_DEFINITIONS: Record<number, TaraDefinition> = {
  1: {
    index: 1,
    name: "Janma",
    type: "NEUTRAL",
    severityLevel: "MILD_CAUTION",
    defaultLabel: "Self & Foundations",
    description: "Physical stress, sensitive health, identity shifts, or mental fatigue.",
    actionAdvice: "Prioritize rest and avoid emotional overexertion.",
  },
  2: {
    index: 2,
    name: "Sampat",
    type: "BENEFIC",
    severityLevel: "SAFE",
    defaultLabel: "Wealth & Prosperity",
    description: "Financial inflow, asset acquisition, and business gains.",
    actionAdvice: "Favorable for investments, negotiations, and product launches.",
  },
  3: {
    index: 3,
    name: "Vipat",
    type: "MALEFIC",
    severityLevel: "WARNING",
    defaultLabel: "Danger & Misfortune",
    description: "Sudden disruptions, accidents, unexpected financial loss, and disputes.",
    actionAdvice: "Avoid speculative investments, unnecessary travel, and new initiatives.",
  },
  4: {
    index: 4,
    name: "Kshema",
    type: "BENEFIC",
    severityLevel: "SAFE",
    defaultLabel: "Well-Being & Protection",
    description: "Security, domestic comfort, peace of mind, and smooth progress.",
    actionAdvice: "Ideal for long-term stabilization, health recovery, and family events.",
  },
  5: {
    index: 5,
    name: "Pratyak",
    type: "MALEFIC",
    severityLevel: "WARNING",
    defaultLabel: "Obstacles & Enmity",
    description: "Resistance, roadblocks, missed deadlines, legal stress, and friction.",
    actionAdvice: "Expect delays; double-check contracts and do not escalate conflicts.",
  },
  6: {
    index: 6,
    name: "Sadhaka",
    type: "BENEFIC",
    severityLevel: "SAFE",
    defaultLabel: "Achievement & Success",
    description: "Goals achieved, tasks accomplished, spiritual alignment, and victory.",
    actionAdvice: "Push hardest here: submit applications, execute key deliverables.",
  },
  7: {
    index: 7,
    name: "Naidhana",
    type: "MALEFIC",
    severityLevel: "CRITICAL",
    defaultLabel: "Destruction & High Risk",
    description: "Highest vulnerability to damage, severe stress, termination, or collapse.",
    actionAdvice: "Strictly avoid critical legal, medical, or commercial commitments.",
  },
  8: {
    index: 8,
    name: "Mitra",
    type: "BENEFIC",
    severityLevel: "SAFE",
    defaultLabel: "Friendship & Alliance",
    description: "Social support, cooperative partnerships, harmony, and joy.",
    actionAdvice: "Network, resolve lingering misunderstandings, and build alliances.",
  },
  9: {
    index: 9,
    name: "Parama Mitra",
    type: "BENEFIC",
    severityLevel: "SAFE",
    defaultLabel: "Great Benefactor",
    description: "Peak good fortune, exceptional mentorship, and breakthrough success.",
    actionAdvice: "High-yield period for asking favors, scaling projects, and spiritual work.",
  },
};

export type Cycle = 1 | 2 | 3;

export interface CycleDefinition {
  cycle: Cycle;
  /** Classical name of the paryaya. */
  name: string;
  /** Short matrix-column label. */
  shortLabel: string;
  impact: string;
}

export const CYCLES: readonly CycleDefinition[] = [
  {
    cycle: 1,
    name: "Janma Paryaya",
    shortLabel: "Self",
    impact: "Physical health, immediate self, vitality.",
  },
  {
    cycle: 2,
    name: "Karma Paryaya",
    shortLabel: "Karma",
    impact: "Career, wealth, social standing.",
  },
  {
    cycle: 3,
    name: "Samhara/Adhana Paryaya",
    shortLabel: "Endings",
    impact: "Psychological state, spirituality, endings, subconscious mind.",
  },
];

/** The nine Vimshottari lords / grahas the engine tracks. */
export const GRAHAS = [
  "Sun",
  "Moon",
  "Mars",
  "Mercury",
  "Jupiter",
  "Venus",
  "Saturn",
  "Rahu",
  "Ketu",
] as const;

const SLOW_MALEFICS: readonly string[] = ["Saturn", "Rahu", "Ketu", "Mars"];
const BENEFIC_TRANSITERS: readonly string[] = ["Jupiter", "Venus", "Moon"];
const FAVORABLE_TARAS: readonly number[] = [2, 4, 6, 8, 9];
const PEAK_TARAS: readonly number[] = [6, 9];

// ---------------------------------------------------------------------------
// Core calculation
// ---------------------------------------------------------------------------

function assertNakshatraId(value: number, label: string): void {
  if (!Number.isInteger(value) || value < 1 || value > 27) {
    throw new RangeError(`${label} must be an integer from 1 to 27, got ${value}`);
  }
}

/** Converts the backend's 0-26 `nakshatra_index` to a 1-27 nakshatra id. */
export function nakshatraIdFromIndex(index: number): number {
  if (!Number.isInteger(index) || index < 0 || index > 26) {
    throw new RangeError(`nakshatra index must be an integer from 0 to 26, got ${index}`);
  }
  return index + 1;
}

export function nakshatraById(id: number): (typeof NAKSHATRAS)[number] {
  assertNakshatraId(id, "nakshatra id");
  return NAKSHATRAS[id - 1];
}

export interface TaraPosition {
  nakshatraId: number;
  nakshatraName: string;
  /** 1-27: how far `nakshatraId` is from the natal star, counting the natal star as 1. */
  distance: number;
  /** 1-9. */
  taraIndex: number;
  taraName: string;
  cycle: Cycle;
  cycleName: string;
}

/** Tara, cycle and distance of `targetNakshatraId` relative to the natal Moon nakshatra. */
export function computeTara(
  natalMoonNakshatraId: number,
  targetNakshatraId: number,
): TaraPosition {
  assertNakshatraId(natalMoonNakshatraId, "natalMoonNakshatraId");
  assertNakshatraId(targetNakshatraId, "targetNakshatraId");

  const distance = ((targetNakshatraId - natalMoonNakshatraId + 27) % 27) + 1;
  const taraIndex = ((distance - 1) % 9) + 1;
  const cycle = Math.ceil(distance / 9) as Cycle;

  return {
    nakshatraId: targetNakshatraId,
    nakshatraName: NAKSHATRAS[targetNakshatraId - 1].name,
    distance,
    taraIndex,
    taraName: TARA_DEFINITIONS[taraIndex].name,
    cycle,
    cycleName: CYCLES[cycle - 1].name,
  };
}

/** Ids of the three nakshatras ruled by `lord` (empty for an unknown lord). */
export function nakshatraIdsForLord(lord: string): number[] {
  return NAKSHATRAS.filter((n) => n.lord === lord).map((n) => n.id);
}

/**
 * Tara of a Dasha lord. All three nakshatras a lord rules are 9 apart, so
 * they always share one Tara index; the first is used. Returns null for a
 * lord that rules no nakshatra.
 */
export function taraOfLord(
  natalMoonNakshatraId: number,
  lord: string,
): TaraPosition | null {
  const [first] = nakshatraIdsForLord(lord);
  if (first === undefined) return null;
  return computeTara(natalMoonNakshatraId, first);
}

export function ordinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

// ---------------------------------------------------------------------------
// Matrix
// ---------------------------------------------------------------------------

export interface ActiveDasha {
  mahadashaLord: string;
  antardashaLord: string;
  mahadashaStartDate?: string;
  mahadashaEndDate?: string;
  mahadashaYearRange?: string;
  mahadashaDateRange?: string;
  mahadashaRemainingText?: string;
  antardashaStartDate?: string;
  antardashaEndDate?: string;
  antardashaDateRange?: string;
  antardashaChangeDate?: string;
  antardashaRemainingText?: string;
  nextAntardashaLord?: string;
}

export interface TransitPlacement {
  planet: string;
  /** 1-27. */
  nakshatraId: number;
  degInNakshatra?: number;
  degRemaining?: number;
  daysRemaining?: number;
  entryDate?: string;
  exitDate?: string;
  dateRange?: string;
  durationRemainingText?: string;
  isRetrograde?: boolean;
  speed?: number;
}

export type PlacementKind = "transit" | "mahadasha" | "antardasha";

export interface MatrixPlacement {
  kind: PlacementKind;
  planet: string;
  /** "Saturn", "MD: Rahu" or "AD: Venus". */
  label: string;
  /** Timing badge, e.g. "2018–2036", "leaves in 18 hrs", etc. */
  timingBadge?: string;
  /** Detailed transition text, e.g. "Changes 28 Dec 2025" or date range. */
  changeDateText?: string;
}

export interface MatrixCell {
  cycle: Cycle;
  nakshatraId: number;
  nakshatraName: string;
  nakshatraLord: string;
  placements: MatrixPlacement[];
}

export interface MatrixRow {
  taraIndex: number;
  definition: TaraDefinition;
  /** Cycle 1, 2, 3 in order. */
  cells: [MatrixCell, MatrixCell, MatrixCell];
}

export interface MatrixOptions {
  dasha?: ActiveDasha | null;
  transits?: readonly TransitPlacement[] | null;
}

/**
 * The 9-row x 3-cycle Navatara table for a natal Moon nakshatra. Transits
 * are chipped onto the nakshatra they occupy; a Dasha lord is chipped onto
 * every nakshatra it rules (all three share one Tara, so it shows once per
 * cycle in its Tara row). Missing `dasha`/`transits` just yield no chips.
 */
export function buildNavataraMatrix(
  natalMoonNakshatraId: number,
  options: MatrixOptions = {},
): MatrixRow[] {
  assertNakshatraId(natalMoonNakshatraId, "natalMoonNakshatraId");
  const { dasha, transits } = options;

  const placementsByNakshatra = new Map<number, MatrixPlacement[]>();
  const addPlacement = (nakshatraId: number, placement: MatrixPlacement) => {
    const existing = placementsByNakshatra.get(nakshatraId);
    if (existing) existing.push(placement);
    else placementsByNakshatra.set(nakshatraId, [placement]);
  };

  if (dasha) {
    for (const id of nakshatraIdsForLord(dasha.mahadashaLord)) {
      addPlacement(id, {
        kind: "mahadasha",
        planet: dasha.mahadashaLord,
        label: `MD: ${dasha.mahadashaLord}`,
        timingBadge: dasha.mahadashaYearRange,
        changeDateText: dasha.mahadashaEndDate ? `Remains until ${dasha.mahadashaEndDate}` : undefined,
      });
    }
    for (const id of nakshatraIdsForLord(dasha.antardashaLord)) {
      addPlacement(id, {
        kind: "antardasha",
        planet: dasha.antardashaLord,
        label: `AD: ${dasha.antardashaLord}`,
        timingBadge: dasha.antardashaDateRange
          ? (dasha.antardashaChangeDate ? `until ${dasha.antardashaChangeDate}` : dasha.antardashaDateRange)
          : undefined,
        changeDateText: dasha.antardashaRemainingText
          ? `${dasha.antardashaRemainingText}${dasha.nextAntardashaLord ? ` · then ${dasha.nextAntardashaLord}` : ""}`
          : undefined,
      });
    }
  }
  for (const transit of transits ?? []) {
    addPlacement(transit.nakshatraId, {
      kind: "transit",
      planet: transit.planet,
      label: transit.planet,
      timingBadge: transit.durationRemainingText ?? (transit.exitDate ? `until ${transit.exitDate}` : undefined),
      changeDateText: transit.dateRange
        ? `${transit.dateRange}${transit.durationRemainingText ? ` (${transit.durationRemainingText})` : ""}`
        : undefined,
    });
  }

  return Array.from({ length: 9 }, (_, i) => {
    const taraIndex = i + 1;
    const cells = CYCLES.map(({ cycle }) => {
      const nakshatraId =
        ((natalMoonNakshatraId - 1 + (cycle - 1) * 9 + i) % 27) + 1;
      const nakshatra = NAKSHATRAS[nakshatraId - 1];
      return {
        cycle,
        nakshatraId,
        nakshatraName: nakshatra.name,
        nakshatraLord: nakshatra.lord,
        placements: placementsByNakshatra.get(nakshatraId) ?? [],
      };
    }) as [MatrixCell, MatrixCell, MatrixCell];
    return { taraIndex, definition: TARA_DEFINITIONS[taraIndex], cells };
  });
}

// ---------------------------------------------------------------------------
// Risk engine
// ---------------------------------------------------------------------------

export interface NavataraUserChart {
  natalMoonNakshatraId: number;
}

export type OverallRiskLevel = "SAFE" | "CAUTION" | "HIGH_ALERT" | "CRITICAL";
export type WarningCategory = "Vipat" | "Pratyak" | "Naidhana";
export type WarningSeverity = "HIGH" | "CRITICAL";
export type AlertSource = "DASHA" | "TRANSIT";

/** When a Tara placement is in force: "Mahadasha", "Antardasha" or "Transit". */
export interface TaraWindow {
  label: "Mahadasha" | "Antardasha" | "Transit";
  /** Pre-formatted date span, e.g. "Mar 3, 2024 – Jan 9, 2027". */
  range: string;
  /** e.g. "changes in 1.2 yrs" or "leaves in 2 days". */
  remaining?: string;
}

export interface NavataraWarning {
  planetOrDasha: string;
  source: AlertSource;
  severity: WarningSeverity;
  taraIndex: number;
  taraName: string;
  /** Empty when the input carried no timing. */
  windows: TaraWindow[];
  /**
   * For TRANSIT warnings, the cycle of the occupied nakshatra. A Dasha lord
   * rules one star in every cycle, so for DASHA warnings this is just the
   * first-listed star's cycle and carries no meaning - don't display it.
   */
  cycle: number;
  cycleName: string;
  category: WarningCategory;
  headline: string;
  detailedMessage: string;
  doAndDont: {
    avoid: string[];
    recommended: string[];
  };
}

export interface NavataraHighlight {
  planetOrDasha: string;
  source: AlertSource;
  taraIndex: number;
  taraName: string;
  windows: TaraWindow[];
  /** Tara 6 (Sadhaka) and Tara 9 (Parama Mitra). */
  isPeak: boolean;
  headline: string;
  detailedMessage: string;
}

/** Janma (Tara 1) notes: not a warning, but drives the CAUTION level. */
export interface NavataraCaution {
  planetOrDasha: string;
  source: AlertSource;
  taraIndex: number;
  taraName: string;
  windows: TaraWindow[];
  headline: string;
  detailedMessage: string;
}

export interface AlertReport {
  overallRiskLevel: OverallRiskLevel;
  warnings: NavataraWarning[];
  favorableHighlights: NavataraHighlight[];
  cautions: NavataraCaution[];
}

const CATEGORY_GUIDANCE: Record<
  WarningCategory,
  { avoid: string[]; recommended: string[] }
> = {
  Vipat: {
    avoid: [
      "Speculative investments",
      "Unnecessary travel",
      "Launching new initiatives",
    ],
    recommended: [
      "Keep a financial and scheduling buffer",
      "Double-check travel and safety arrangements",
      "Stick to routine, well-understood work",
    ],
  },
  Pratyak: {
    avoid: [
      "Escalating conflicts or disputes",
      "Signing contracts without a second review",
      "Committing to tight deadlines",
    ],
    recommended: [
      "Build extra time into plans",
      "Re-read contracts and agreements twice",
      "Negotiate patiently and keep communication calm",
    ],
  },
  Naidhana: {
    avoid: [
      "Major contract signings",
      "High-risk investments",
      "Critical legal, medical, or commercial commitments that can wait",
    ],
    recommended: [
      "Postpone big, irreversible decisions",
      "Prioritize rest, safety, and routine health upkeep",
      "Lean on low-stakes work and spiritual practice",
    ],
  },
};

interface Source {
  planetOrDasha: string;
  planet: string;
  source: AlertSource;
  position: TaraPosition;
  /** Dasha roles this source covers (empty for transits). */
  roles: ("Mahadasha" | "Antardasha")[];
  windows: TaraWindow[];
}

function dashaWindows(dasha: ActiveDasha, roles: Source["roles"]): TaraWindow[] {
  const windows: TaraWindow[] = [];
  if (roles.includes("Mahadasha")) {
    const range = dasha.mahadashaDateRange ?? dasha.mahadashaYearRange;
    if (range) windows.push({ label: "Mahadasha", range, remaining: dasha.mahadashaRemainingText });
  }
  if (roles.includes("Antardasha") && dasha.antardashaDateRange) {
    windows.push({
      label: "Antardasha",
      range: dasha.antardashaDateRange,
      remaining: dasha.antardashaRemainingText,
    });
  }
  return windows;
}

function categoryFor(taraIndex: number): WarningCategory | null {
  if (taraIndex === 3) return "Vipat";
  if (taraIndex === 5) return "Pratyak";
  if (taraIndex === 7) return "Naidhana";
  return null;
}

function dashaSources(
  natalId: number,
  dasha: ActiveDasha | null | undefined,
): Source[] {
  if (!dasha) return [];
  const build = (
    lord: string,
    roles: Source["roles"],
    name: string,
  ): Source | null => {
    const position = taraOfLord(natalId, lord);
    if (!position) return null;
    return {
      planetOrDasha: name,
      planet: lord,
      source: "DASHA",
      position,
      roles,
      windows: dashaWindows(dasha, roles),
    };
  };

  // The first antardasha of every mahadasha has the same lord; report that
  // overlap once instead of as two identical cards.
  const sources =
    dasha.mahadashaLord === dasha.antardashaLord
      ? [
          build(
            dasha.mahadashaLord,
            ["Mahadasha", "Antardasha"],
            `Mahadasha & Antardasha: ${dasha.mahadashaLord}`,
          ),
        ]
      : [
          build(dasha.mahadashaLord, ["Mahadasha"], `Mahadasha: ${dasha.mahadashaLord}`),
          build(dasha.antardashaLord, ["Antardasha"], `Antardasha: ${dasha.antardashaLord}`),
        ];
  return sources.filter((s): s is Source => s !== null);
}

function transitSources(
  natalId: number,
  transits: readonly TransitPlacement[] | null | undefined,
): Source[] {
  return (transits ?? []).map((t) => ({
    planetOrDasha: t.planet,
    planet: t.planet,
    source: "TRANSIT" as const,
    position: computeTara(natalId, t.nakshatraId),
    roles: [],
    windows: t.dateRange
      ? [{ label: "Transit" as const, range: t.dateRange, remaining: t.durationRemainingText }]
      : [],
  }));
}

function describeDashaRole(source: Source): string {
  return source.roles.join(" and ");
}

function buildWarning(
  source: Source,
  category: WarningCategory,
  severity: WarningSeverity,
  moonDashaContext: string | null,
): NavataraWarning {
  const { position } = source;
  const definition = TARA_DEFINITIONS[position.taraIndex];
  const tara = `${ordinal(position.taraIndex)} Tara (${position.taraName})`;
  const guidance = CATEGORY_GUIDANCE[category];

  let headline: string;
  let detailedMessage: string;

  if (source.source === "DASHA") {
    const ruled = nakshatraIdsForLord(source.planet)
      .map((id) => NAKSHATRAS[id - 1].name)
      .join(", ");
    headline = `Dasha Alert: ${source.planet} (${describeDashaRole(source)}) rules your ${tara}`;
    detailedMessage =
      `${source.planet} rules ${ruled}, which fall in your ${tara}. ${definition.description} ` +
      `Because this is your running ${describeDashaRole(source)} lord, the influence lasts for the whole period, not just a few days. ` +
      definition.actionAdvice;
  } else if (source.planet === "Moon") {
    headline = `Daily Moon Alert: the Moon is in your ${tara}`;
    detailedMessage =
      `The transiting Moon is in ${position.nakshatraName} (${position.cycleName}), your ${tara}. ` +
      `${definition.description} ` +
      (moonDashaContext ? `${moonDashaContext} ` : "") +
      `This is a short-lived, day-level influence. ${definition.actionAdvice}`;
  } else {
    headline = `Transit Alert: ${source.planet} is active in your ${tara}`;
    detailedMessage =
      `${source.planet} is transiting ${position.nakshatraName} (${position.cycleName}), your ${tara}. ` +
      `${definition.description} ` +
      (category === "Naidhana"
        ? "Postpone major contract signings and high-risk investments until this transit clears."
        : definition.actionAdvice);
  }

  return {
    planetOrDasha: source.planetOrDasha,
    source: source.source,
    severity,
    taraIndex: position.taraIndex,
    taraName: position.taraName,
    windows: source.windows,
    cycle: position.cycle,
    cycleName: position.cycleName,
    category,
    headline,
    detailedMessage,
    doAndDont: {
      avoid: [...guidance.avoid],
      recommended: [...guidance.recommended],
    },
  };
}

function buildHighlight(source: Source): NavataraHighlight {
  const { position } = source;
  const definition = TARA_DEFINITIONS[position.taraIndex];
  const tara = `${ordinal(position.taraIndex)} Tara (${position.taraName})`;
  const isPeak = PEAK_TARAS.includes(position.taraIndex);

  if (source.source === "DASHA") {
    return {
      planetOrDasha: source.planetOrDasha,
      source: "DASHA",
      taraIndex: position.taraIndex,
      taraName: position.taraName,
      windows: source.windows,
      isPeak,
      headline: `${source.planet} (${describeDashaRole(source)}) rules your ${tara} - ${definition.defaultLabel}`,
      detailedMessage: `${definition.description} ${definition.actionAdvice}`,
    };
  }
  return {
    planetOrDasha: source.planetOrDasha,
    source: "TRANSIT",
    taraIndex: position.taraIndex,
    taraName: position.taraName,
    windows: source.windows,
    isPeak,
    headline: `${source.planet} is transiting your ${tara} - ${definition.defaultLabel}`,
    detailedMessage:
      `${source.planet} is in ${position.nakshatraName} (${position.cycleName}). ` +
      `${definition.description} ${definition.actionAdvice}`,
  };
}

function buildCaution(source: Source): NavataraCaution {
  const { position } = source;
  const definition = TARA_DEFINITIONS[position.taraIndex];
  const tara = `${ordinal(position.taraIndex)} Tara (${position.taraName})`;
  const who =
    source.source === "DASHA"
      ? `${source.planet} (${describeDashaRole(source)}) rules your ${tara}`
      : `The transiting ${source.planet} is in your ${tara}`;
  return {
    planetOrDasha: source.planetOrDasha,
    source: source.source,
    taraIndex: position.taraIndex,
    taraName: position.taraName,
    windows: source.windows,
    headline: `Gentle caution: ${who}`,
    detailedMessage: `${definition.description} ${definition.actionAdvice}`,
  };
}

/**
 * Evaluates Dasha and transit Taras into an `AlertReport`.
 *
 * `activeDasha` and `currentTransits` are both optional: if either is
 * missing the rules that need it are skipped, and with neither the report is
 * an empty SAFE one (the base matrix from `buildNavataraMatrix` is still
 * available on its own).
 *
 * Rules (spec section 3):
 * - CRITICAL: a Mahadasha/Antardasha lord in Tara 7; Saturn/Rahu/Ketu/Mars
 *   transiting Tara 7; the transiting Moon in Tara 7 while a Dasha lord is
 *   in Tara 3 or 5.
 * - HIGH: a Dasha lord in Tara 3/5; Saturn/Mars/Rahu/Ketu transiting Tara
 *   3/5; the transiting Moon in Tara 3/5.
 * - Favorable: a Dasha lord, or transiting Jupiter/Venus/Moon, in Tara
 *   2/4/6/8/9 (6 and 9 flagged as peak).
 * - The spec does not say what a transiting Moon alone in Tara 7 is (no
 *   Dasha trigger). It is treated as HIGH, matching how Moon in Tara 3/5 is
 *   handled, rather than silently ignored.
 * - CAUTION (no warnings): a Dasha lord or the transiting Moon in Tara 1.
 */
export function evaluateNavataraRisks(
  userChart: NavataraUserChart,
  activeDasha?: ActiveDasha | null,
  currentTransits?: readonly TransitPlacement[] | null,
): AlertReport {
  const natalId = userChart.natalMoonNakshatraId;
  assertNakshatraId(natalId, "natalMoonNakshatraId");

  const dasha = dashaSources(natalId, activeDasha);
  const transits = transitSources(natalId, currentTransits);
  const dashaInVipatOrPratyak = dasha.some(
    (s) => s.position.taraIndex === 3 || s.position.taraIndex === 5,
  );

  const warnings: NavataraWarning[] = [];
  const favorableHighlights: NavataraHighlight[] = [];
  const cautions: NavataraCaution[] = [];

  for (const source of [...dasha, ...transits]) {
    const { taraIndex } = source.position;
    const category = categoryFor(taraIndex);
    const isMoonTransit = source.source === "TRANSIT" && source.planet === "Moon";

    if (category) {
      let severity: WarningSeverity | null = null;
      let moonContext: string | null = null;

      if (source.source === "DASHA") {
        severity = taraIndex === 7 ? "CRITICAL" : "HIGH";
      } else if (isMoonTransit) {
        if (taraIndex === 7) {
          severity = dashaInVipatOrPratyak ? "CRITICAL" : "HIGH";
          if (dashaInVipatOrPratyak) {
            moonContext =
              "Your running Dasha already sits in a Vipat/Pratyak Tara, so today's Naidhana Moon compounds it.";
          }
        } else {
          severity = "HIGH";
        }
      } else if (SLOW_MALEFICS.includes(source.planet)) {
        severity = taraIndex === 7 ? "CRITICAL" : "HIGH";
      }

      if (severity) {
        warnings.push(buildWarning(source, category, severity, moonContext));
      }
    }

    const eligibleForFavorable =
      source.source === "DASHA" || BENEFIC_TRANSITERS.includes(source.planet);
    if (eligibleForFavorable && FAVORABLE_TARAS.includes(taraIndex)) {
      favorableHighlights.push(buildHighlight(source));
    }

    if (
      taraIndex === 1 &&
      (source.source === "DASHA" || isMoonTransit)
    ) {
      cautions.push(buildCaution(source));
    }
  }

  // Critical first, then by the order sources were evaluated (Dasha, then transits).
  warnings.sort(
    (a, b) => Number(b.severity === "CRITICAL") - Number(a.severity === "CRITICAL"),
  );
  // Peak Taras (6, 9) first.
  favorableHighlights.sort((a, b) => Number(b.isPeak) - Number(a.isPeak));

  let overallRiskLevel: OverallRiskLevel = "SAFE";
  if (warnings.some((w) => w.severity === "CRITICAL")) overallRiskLevel = "CRITICAL";
  else if (warnings.length > 0) overallRiskLevel = "HIGH_ALERT";
  else if (cautions.length > 0) overallRiskLevel = "CAUTION";

  return { overallRiskLevel, warnings, favorableHighlights, cautions };
}

// ---------------------------------------------------------------------------
// Presentation helpers
// ---------------------------------------------------------------------------

export interface EnergyRating {
  taraIndex: number;
  taraName: string;
  cycle: Cycle;
  severityLevel: TaraSeverity;
  /** e.g. "Sampat - 2nd Tara (Cycle 1): Favorable for Wealth & Prosperity". */
  summary: string;
}

/** "Today's Energy Rating" for a Tara position (normally the transiting Moon's). */
export function describeEnergyRating(position: TaraPosition): EnergyRating {
  const definition = TARA_DEFINITIONS[position.taraIndex];
  let phrase: string;
  switch (definition.severityLevel) {
    case "SAFE":
      phrase = `Favorable for ${definition.defaultLabel}`;
      break;
    case "MILD_CAUTION":
      phrase = `Go gently - ${definition.defaultLabel}`;
      break;
    default:
      phrase = `Unfavorable - ${definition.defaultLabel}`;
  }
  return {
    taraIndex: position.taraIndex,
    taraName: position.taraName,
    cycle: position.cycle,
    severityLevel: definition.severityLevel,
    summary: `${position.taraName} - ${ordinal(position.taraIndex)} Tara (Cycle ${position.cycle}): ${phrase}`,
  };
}

export interface Recommendations {
  /** Advice for the benefic Taras currently active. */
  goAhead: string[];
  /** Things to avoid while inauspicious Taras are active. */
  holdOff: string[];
}

export function buildRecommendations(report: AlertReport): Recommendations {
  const unique = (items: string[]) => Array.from(new Set(items));
  return {
    goAhead: unique(
      report.favorableHighlights.map((h) => TARA_DEFINITIONS[h.taraIndex].actionAdvice),
    ),
    holdOff: unique(report.warnings.flatMap((w) => w.doAndDont.avoid)),
  };
}
