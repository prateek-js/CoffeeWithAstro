import type { PlanetName } from "@/lib/chart-lab/parse-chart-text";
import { CHART_PLANET_ORDER } from "@/lib/chart-lab/vocabulary";
import type { ChartData } from "@/types/chart";

export interface PublicPlanet {
  name: PlanetName;
  signIndex: number;
  house: number;
  nakshatraIndex: number;
  pada: number;
  retrograde: boolean;
}

export interface PublicChartSnapshot {
  birthYear: number;
  placeCity: string;
  ascSignIndex: number;
  moonSignIndex: number;
  moonNakshatraIndex: number;
  birthMahadashaLord: string;
  planets: PublicPlanet[];
  placementKeys: string[];
}

export function buildPublicSnapshot({
  dateOfBirth,
  placeCity,
  chart,
}: {
  dateOfBirth: Date;
  placeCity: string;
  chart: ChartData;
}): PublicChartSnapshot {
  const city = placeCity.trim();
  if (!city || city.length > 240) throw new Error("A resolved city-level place is required");
  const birthYear = dateOfBirth.getUTCFullYear();
  if (!Number.isInteger(birthYear)) throw new Error("A valid birth date is required");
  const ascendant = chart.planets.find((planet) => planet.name === "Ascendant");
  const moon = chart.planets.find((planet) => planet.name === "Moon");
  const birthMahadashaLord = chart.dashas.dashas[0]?.lord;
  if (!ascendant) throw new Error("Ascendant is required for a public chart");
  if (!moon) throw new Error("Moon is required for a public chart");
  if (!birthMahadashaLord) throw new Error("Birth Dasha is required for a public chart");

  const planets = CHART_PLANET_ORDER.flatMap((name) => {
    const planet = chart.planets.find((candidate) => candidate.name === name);
    if (!planet) return [];
    return [{
      name,
      signIndex: planet.sign_index,
      house: planet.house_number,
      nakshatraIndex: planet.nakshatra_index,
      pada: planet.pada,
      retrograde: planet.retrograde,
    }];
  });
  const placementKeys = planets.flatMap((planet) => [
    `${planet.name}:sign:${planet.signIndex}`,
    `${planet.name}:house:${planet.house}`,
  ]);

  return {
    birthYear,
    placeCity: city,
    ascSignIndex: ascendant.sign_index,
    moonSignIndex: moon.sign_index,
    moonNakshatraIndex: moon.nakshatra_index,
    birthMahadashaLord,
    planets,
    placementKeys,
  };
}

export function chartLabel(publicChartId: string): string {
  let hash = 2166136261;
  for (let index = 0; index < publicChartId.length; index += 1) {
    hash ^= publicChartId.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `Chart ${(hash >>> 0).toString(16).toUpperCase().padStart(8, "0").slice(0, 4)}`;
}
