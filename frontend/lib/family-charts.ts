import {
  DIVISIONAL_CHART_NAMES,
  divisionalChartPlanets,
  type ChartData,
  type ChartPlanet,
} from "@/types/chart";

export const MAX_FAMILY_MEMBERS = 4;
export const FAMILY_STORAGE_KEY = "cwa:family-members";
export const DEFAULT_FAMILY_VARGA = "D1";

/** Active chart first, then the rest in the given order, capped at the member limit. */
export function defaultFamilySelection(ids: readonly string[], activeId: string | null): string[] {
  const ordered = activeId && ids.includes(activeId) ? [activeId, ...ids.filter((id) => id !== activeId)] : [...ids];
  return ordered.slice(0, MAX_FAMILY_MEMBERS);
}

/**
 * Turns a stored selection into ids that still exist. Returns null when
 * nothing usable was stored (never saved, corrupt, or every stored chart was
 * deleted), so the caller falls back to the default. A saved empty selection
 * is honoured: the user cleared it on purpose.
 */
export function parseFamilySelection(raw: string | null, validIds: readonly string[]): string[] | null {
  if (raw === null) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!Array.isArray(parsed)) return null;
  const valid = new Set(validIds);
  const kept: string[] = [];
  for (const entry of parsed) {
    if (typeof entry === "string" && valid.has(entry) && !kept.includes(entry)) kept.push(entry);
  }
  if (kept.length === 0 && parsed.length > 0) return null;
  return kept.slice(0, MAX_FAMILY_MEMBERS);
}

/** Removes `id` if selected, otherwise adds it unless the member limit is reached. */
export function toggleFamilyMember(selection: readonly string[], id: string): string[] {
  if (selection.includes(id)) return selection.filter((entry) => entry !== id);
  if (selection.length >= MAX_FAMILY_MEMBERS) return [...selection];
  return [...selection, id];
}

export function vargaLabel(vargaId: string): string {
  return DIVISIONAL_CHART_NAMES.find((varga) => varga.id === vargaId)?.label ?? vargaId;
}

/**
 * Planets of one varga with house numbers. D1 comes from the natal planets
 * (real degrees and the chart's house system) because the backend's D1
 * divisional entry carries zeroed degrees; every other varga is whole-sign
 * from its own Ascendant. Null when the varga is missing from the payload.
 */
export function familyVargaPlanets(chart: ChartData, vargaId: string): ChartPlanet[] | null {
  if (vargaId === DEFAULT_FAMILY_VARGA) return chart.planets;
  return divisionalChartPlanets(chart.divisional_charts[vargaId]);
}

export interface FamilySigns {
  lagna: string | null;
  moon: string | null;
  sun: string | null;
}

/** The Lagna, Moon and Sun signs of a varga, for the side-by-side summary line. */
export function familySigns(planets: readonly ChartPlanet[]): FamilySigns {
  const signOf = (name: string) => planets.find((planet) => planet.name === name)?.sign_name ?? null;
  return { lagna: signOf("Ascendant"), moon: signOf("Moon"), sun: signOf("Sun") };
}

/** Deterministic (server and client agree) birth-date label, e.g. "Mar 4, 1990". */
export function formatBirthDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}
