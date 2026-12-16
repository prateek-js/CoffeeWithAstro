import { CHART_PLANET_ORDER } from "@/lib/chart-lab/vocabulary";

export interface ResearchFilters {
  ascSign?: number;
  moonSign?: number;
  moonNakshatra?: number;
  dashaLord?: string;
  placements?: { planet: string; sign?: number; house?: number }[];
}

export type ResearchQuery =
  | { filters: ResearchFilters; limit: number; cursor?: string }
  | { error: string };

const PLANETS: readonly string[] = CHART_PLANET_ORDER;

function indexedInteger(value: string, minimum: number, maximum: number): number | null {
  if (!/^\d+$/.test(value)) return null;
  const parsed = Number(value);
  return parsed >= minimum && parsed <= maximum ? parsed : null;
}

export function parseResearchQuery(searchParams: URLSearchParams): ResearchQuery {
  const filters: ResearchFilters = {};
  for (const [parameter, field, maximum] of [
    ["ascSign", "ascSign", 11],
    ["moonSign", "moonSign", 11],
    ["moonNakshatra", "moonNakshatra", 26],
  ] as const) {
    const value = searchParams.get(parameter);
    if (value === null) continue;
    const parsed = indexedInteger(value, 0, maximum);
    if (parsed === null) return { error: `invalid_${parameter}` };
    filters[field] = parsed;
  }

  const dashaLord = searchParams.get("dashaLord");
  if (dashaLord !== null) {
    if (!PLANETS.includes(dashaLord)) return { error: "invalid_dashaLord" };
    filters.dashaLord = dashaLord;
  }

  const placementInputs = searchParams.getAll("placement");
  if (placementInputs.length > 0) {
    const placements: NonNullable<ResearchFilters["placements"]> = [];
    for (const input of placementInputs) {
      const [planet, dimension, rawValue, extra] = input.split(":");
      if (!PLANETS.includes(planet) || (dimension !== "sign" && dimension !== "house") ||
          extra !== undefined || rawValue === undefined) return { error: "invalid_placement" };
      const parsed = indexedInteger(rawValue, dimension === "sign" ? 0 : 1, dimension === "sign" ? 11 : 12);
      if (parsed === null) return { error: "invalid_placement" };
      placements.push(dimension === "sign" ? { planet, sign: parsed } : { planet, house: parsed });
    }
    filters.placements = placements;
  }

  const rawLimit = searchParams.get("limit");
  let limit = 20;
  if (rawLimit !== null) {
    if (!/^-?\d+$/.test(rawLimit)) return { error: "invalid_limit" };
    limit = Math.min(50, Math.max(1, Number(rawLimit)));
  }

  const rawCursor = searchParams.get("cursor");
  if (rawCursor === "") return { error: "invalid_cursor" };
  if (rawCursor !== null && !/^[A-Za-z0-9_-]{1,100}$/.test(rawCursor)) {
    return { error: "invalid_cursor" };
  }
  return rawCursor ? { filters, limit, cursor: rawCursor } : { filters, limit };
}
