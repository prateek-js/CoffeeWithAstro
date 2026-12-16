import type { ChartPlanet } from "@/types/chart";

/**
 * Classical Vedic exaltation (uccha) and debilitation (neecha) rules.
 * Sign indices: 0 = Aries, 1 = Taurus, ..., 11 = Pisces.
 */
export function computeVedicDignity(
  planetName: string,
  signIndex?: number,
  degreeInSign?: number,
): "exalted" | "debilitated" | "moolatrikona" | "own" | "neutral" {
  if (signIndex === undefined || degreeInSign === undefined) {
    return "neutral";
  }

  if (planetName === "Sun") {
    if (signIndex === 0) return degreeInSign <= 10.0 ? "exalted" : "neutral";
    if (signIndex === 6) return degreeInSign <= 10.0 ? "debilitated" : "neutral";
    if (signIndex === 4) return degreeInSign <= 20.0 ? "moolatrikona" : "own";
    return "neutral";
  }
  if (planetName === "Moon") {
    if (signIndex === 1) return degreeInSign <= 3.0 ? "exalted" : "moolatrikona";
    if (signIndex === 7) return degreeInSign <= 3.0 ? "debilitated" : "neutral";
    if (signIndex === 3) return "own";
    return "neutral";
  }
  if (planetName === "Mars") {
    if (signIndex === 9) return degreeInSign <= 28.0 ? "exalted" : "neutral";
    if (signIndex === 3) return degreeInSign <= 28.0 ? "debilitated" : "neutral";
    if (signIndex === 0) return degreeInSign <= 12.0 ? "moolatrikona" : "own";
    if (signIndex === 7) return "own";
    return "neutral";
  }
  if (planetName === "Mercury") {
    if (signIndex === 5) {
      if (degreeInSign <= 15.0) return "exalted";
      if (degreeInSign <= 20.0) return "moolatrikona";
      return "own";
    }
    if (signIndex === 11) return degreeInSign <= 15.0 ? "debilitated" : "neutral";
    if (signIndex === 2) return "own";
    return "neutral";
  }
  if (planetName === "Jupiter") {
    if (signIndex === 3) return degreeInSign <= 5.0 ? "exalted" : "neutral";
    if (signIndex === 9) return degreeInSign <= 5.0 ? "debilitated" : "neutral";
    if (signIndex === 8) return degreeInSign <= 10.0 ? "moolatrikona" : "own";
    if (signIndex === 11) return "own";
    return "neutral";
  }
  if (planetName === "Venus") {
    if (signIndex === 11) return degreeInSign <= 27.0 ? "exalted" : "neutral";
    if (signIndex === 5) return degreeInSign <= 27.0 ? "debilitated" : "neutral";
    if (signIndex === 6) return degreeInSign <= 15.0 ? "moolatrikona" : "own";
    if (signIndex === 1) return "own";
    return "neutral";
  }
  if (planetName === "Saturn") {
    if (signIndex === 6) return degreeInSign <= 20.0 ? "exalted" : "neutral";
    if (signIndex === 0) return degreeInSign <= 20.0 ? "debilitated" : "neutral";
    if (signIndex === 10) return degreeInSign <= 20.0 ? "moolatrikona" : "own";
    if (signIndex === 9) return "own";
    return "neutral";
  }

  return "neutral";
}

/**
 * Check if a planet is retrograde.
 * In Vedic astrology, Rahu and Ketu naturally move retrograde at all times,
 * so they are never marked or displayed as retrograde in charts.
 */
export function isPlanetRetrograde(planet?: { name: string; retrograde?: boolean } | null): boolean {
  if (!planet) return false;
  if (planet.name === "Rahu" || planet.name === "Ketu" || planet.name === "Ascendant") {
    return false;
  }
  return Boolean(planet.retrograde);
}

/**
 * Smallest angular separation between two longitudes on the 360° circle, in [0, 180].
 */
export function angularSeparation(lon1: number, lon2: number): number {
  const diff = Math.abs(lon1 - lon2) % 360;
  return Math.min(diff, 360 - diff);
}

/**
 * Check if a planet is combust (too close to the Sun, within 8° orb).
 * Sun cannot combust itself, and shadow/auxiliary points (Rahu, Ketu, Ascendant) are not combust.
 */
export function isPlanetCombust(
  planet: { name: string; longitude?: number; is_combust?: boolean },
  allPlanets?: Array<{ name: string; longitude?: number }>,
): boolean {
  if (
    planet.name === "Sun" ||
    planet.name === "Rahu" ||
    planet.name === "Ketu" ||
    planet.name === "Ascendant"
  ) {
    return false;
  }

  if (planet.is_combust !== undefined) {
    return Boolean(planet.is_combust);
  }

  if (planet.longitude !== undefined && allPlanets && allPlanets.length > 0) {
    const sun = allPlanets.find((p) => p.name === "Sun");
    if (sun && sun.longitude !== undefined) {
      return angularSeparation(planet.longitude, sun.longitude) <= 8.0;
    }
  }

  return false;
}

export function isPlanetExalted(planet: {
  name: string;
  sign_index?: number;
  degree_in_sign?: number;
  dignity?: string;
}): boolean {
  if (planet.dignity) {
    return planet.dignity === "exalted";
  }
  return computeVedicDignity(planet.name, planet.sign_index, planet.degree_in_sign) === "exalted";
}

export function isPlanetDebilitated(planet: {
  name: string;
  sign_index?: number;
  degree_in_sign?: number;
  dignity?: string;
}): boolean {
  if (planet.dignity) {
    return planet.dignity === "debilitated";
  }
  return computeVedicDignity(planet.name, planet.sign_index, planet.degree_in_sign) === "debilitated";
}

export interface PlanetStatusInfo {
  isRetrograde: boolean;
  isCombust: boolean;
  isExalted: boolean;
  isDebilitated: boolean;
  hasAnyState: boolean;
}

export function getPlanetStatusInfo(
  planet: ChartPlanet,
  allPlanets?: ChartPlanet[],
): PlanetStatusInfo {
  const isRetrograde = isPlanetRetrograde(planet);
  const isCombust = isPlanetCombust(planet, allPlanets);
  const isExalted = isPlanetExalted(planet);
  const isDebilitated = isPlanetDebilitated(planet);

  return {
    isRetrograde,
    isCombust,
    isExalted,
    isDebilitated,
    hasAnyState: isRetrograde || isCombust || isExalted || isDebilitated,
  };
}

export function formatPlanetDegree(degreeInSign: number): string {
  return `${degreeInSign.toFixed(2)}°`;
}

/**
 * Builds a clear, human-readable tooltip text for SVG <title> elements.
 * e.g. "Jupiter • 14.52° Cancer • Retrograde, Exalted"
 */
export function getPlanetTooltipSummary(
  planet: ChartPlanet,
  allPlanets?: ChartPlanet[],
): string {
  const parts: string[] = [planet.name];

  const hasDegree = planet.precision?.degree ?? true;
  if (hasDegree && planet.degree_in_sign !== undefined) {
    const degStr = `${planet.precision?.approximateDegree ? "~" : ""}${formatPlanetDegree(planet.degree_in_sign)}`;
    if (planet.sign_name) {
      parts.push(`${degStr} ${planet.sign_name}`);
    } else {
      parts.push(degStr);
    }
  } else if (!hasDegree && planet.sign_name) {
    parts.push(planet.sign_name);
  }

  const { isRetrograde, isExalted, isDebilitated } = getPlanetStatusInfo(
    planet,
    allPlanets,
  );
  const isCombust = hasDegree && getPlanetStatusInfo(planet, allPlanets).isCombust;
  const states: string[] = [];
  if (isRetrograde) states.push("Retrograde");
  if (isCombust) states.push("Combust");
  if (isExalted) states.push("Exalted");
  if (isDebilitated) states.push("Debilitated");

  if (states.length > 0) {
    parts.push(states.join(", "));
  }

  return parts.join(" • ");
}
