import type { PlanetName } from "@/lib/chart-lab/parse-chart-text";
import { CHART_PLANET_ORDER } from "@/lib/chart-lab/vocabulary";
import { chartLabel, type PublicPlanet } from "@/lib/public-chart";

export interface ResearchChartRecord {
  id: string;
  birthYear: number;
  placeCity: string;
  ascSignIndex: number;
  moonSignIndex: number;
  moonNakshatraIndex: number;
  birthMahadashaLord: string;
  planets?: unknown;
  kundli: { userId: string };
}

function reducedPlanets(value: unknown): PublicPlanet[] {
  if (!Array.isArray(value)) throw new Error("Invalid public chart planets");
  return value.map((entry) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) throw new Error("Invalid public chart planets");
    const raw = entry as Record<string, unknown>;
    const valid = CHART_PLANET_ORDER.includes(raw.name as PlanetName) &&
      Number.isInteger(raw.signIndex) && (raw.signIndex as number) >= 0 && (raw.signIndex as number) <= 11 &&
      Number.isInteger(raw.house) && (raw.house as number) >= 1 && (raw.house as number) <= 12 &&
      Number.isInteger(raw.nakshatraIndex) && (raw.nakshatraIndex as number) >= 0 && (raw.nakshatraIndex as number) <= 26 &&
      Number.isInteger(raw.pada) && (raw.pada as number) >= 1 && (raw.pada as number) <= 4 &&
      typeof raw.retrograde === "boolean";
    if (!valid) throw new Error("Invalid public chart planets");
    return {
      name: raw.name as PlanetName,
      signIndex: raw.signIndex as number,
      house: raw.house as number,
      nakshatraIndex: raw.nakshatraIndex as number,
      pada: raw.pada as number,
      retrograde: raw.retrograde === true,
    };
  });
}

export function toResearchListItem(row: ResearchChartRecord, viewerUserId: string) {
  return {
    id: row.id,
    label: chartLabel(row.id),
    birthYear: row.birthYear,
    placeCity: row.placeCity,
    ascSignIndex: row.ascSignIndex,
    moonSignIndex: row.moonSignIndex,
    moonNakshatraIndex: row.moonNakshatraIndex,
    birthMahadashaLord: row.birthMahadashaLord,
    mine: row.kundli.userId === viewerUserId,
  };
}

export function toResearchDetailItem(row: ResearchChartRecord, viewerUserId: string) {
  return {
    ...toResearchListItem(row, viewerUserId),
    planets: reducedPlanets(row.planets),
  };
}
