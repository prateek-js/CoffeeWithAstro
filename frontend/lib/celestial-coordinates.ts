/**
 * Celestial coordinate mathematics and Vedic astrology mappings for the
 * 3D Celestial Birth Chart Reader (TASK-016 & TASK-017).
 */
import type { ChartPlanet } from "@/types/chart";

export interface ZodiacSignInfo {
  index: number; // 0 to 11
  name: string;
  sanskrit: string;
  symbol: string;
  startDeg: number;
  endDeg: number;
  element: "fire" | "earth" | "air" | "water";
  color: string;
}

export const ZODIAC_SIGNS: readonly ZodiacSignInfo[] = [
  { index: 0, name: "Aries", sanskrit: "Mesha", symbol: "♈", startDeg: 0, endDeg: 30, element: "fire", color: "#EF4444" },
  { index: 1, name: "Taurus", sanskrit: "Vrishabha", symbol: "♉", startDeg: 30, endDeg: 60, element: "earth", color: "#10B981" },
  { index: 2, name: "Gemini", sanskrit: "Mithuna", symbol: "♊", startDeg: 60, endDeg: 90, element: "air", color: "#F59E0B" },
  { index: 3, name: "Cancer", sanskrit: "Karka", symbol: "♋", startDeg: 90, endDeg: 120, element: "water", color: "#60A5FA" },
  { index: 4, name: "Leo", sanskrit: "Simha", symbol: "♌", startDeg: 120, endDeg: 150, element: "fire", color: "#F97316" },
  { index: 5, name: "Virgo", sanskrit: "Kanya", symbol: "♍", startDeg: 150, endDeg: 180, element: "earth", color: "#34D399" },
  { index: 6, name: "Libra", sanskrit: "Tula", symbol: "♎", startDeg: 180, endDeg: 210, element: "air", color: "#EC4899" },
  { index: 7, name: "Scorpio", sanskrit: "Vrischika", symbol: "♏", startDeg: 210, endDeg: 240, element: "water", color: "#DC2626" },
  { index: 8, name: "Sagittarius", sanskrit: "Dhanu", symbol: "♐", startDeg: 240, endDeg: 270, element: "fire", color: "#D97706" },
  { index: 9, name: "Capricorn", sanskrit: "Makara", symbol: "♑", startDeg: 270, endDeg: 300, element: "earth", color: "#059669" },
  { index: 10, name: "Aquarius", sanskrit: "Kumbha", symbol: "♒", startDeg: 300, endDeg: 330, element: "air", color: "#8B5CF6" },
  { index: 11, name: "Pisces", sanskrit: "Meena", symbol: "♓", startDeg: 330, endDeg: 360, element: "water", color: "#3B82F6" },
] as const;

export interface PlanetStyling {
  name: string;
  sanskrit: string;
  symbol: string;
  color: string;
  emissive: string;
  orbitRadius: number;
  size: number;
  inclinationDeg: number;
}

export const PLANET_STYLING: Record<string, PlanetStyling> = {
  Sun: { name: "Sun", sanskrit: "Surya", symbol: "☉", color: "#F59E0B", emissive: "#D97706", orbitRadius: 14, size: 2.2, inclinationDeg: 0 },
  Moon: { name: "Moon", sanskrit: "Chandra", symbol: "☽", color: "#E0E7FF", emissive: "#A5B4FC", orbitRadius: 10, size: 1.6, inclinationDeg: 5.1 },
  Mars: { name: "Mars", sanskrit: "Mangala", symbol: "♂", color: "#EF4444", emissive: "#B91C1C", orbitRadius: 18, size: 1.45, inclinationDeg: 1.85 },
  Mercury: { name: "Mercury", sanskrit: "Budha", symbol: "☿", color: "#10B981", emissive: "#047857", orbitRadius: 12, size: 1.35, inclinationDeg: 7.0 },
  Jupiter: { name: "Jupiter", sanskrit: "Guru", symbol: "♃", color: "#FBBF24", emissive: "#B45309", orbitRadius: 22, size: 2.1, inclinationDeg: 1.3 },
  Venus: { name: "Venus", sanskrit: "Shukra", symbol: "♀", color: "#F472B6", emissive: "#BE185D", orbitRadius: 16, size: 1.55, inclinationDeg: 3.39 },
  Saturn: { name: "Saturn", sanskrit: "Shani", symbol: "♄", color: "#818CF8", emissive: "#4338CA", orbitRadius: 26, size: 1.85, inclinationDeg: 2.48 },
  Rahu: { name: "Rahu", sanskrit: "Rahu", symbol: "☊", color: "#A78BFA", emissive: "#6D28D9", orbitRadius: 20, size: 1.4, inclinationDeg: -3.5 },
  Ketu: { name: "Ketu", sanskrit: "Ketu", symbol: "☋", color: "#9CA3AF", emissive: "#4B5563", orbitRadius: 20, size: 1.4, inclinationDeg: 3.5 },
  Ascendant: { name: "Ascendant", sanskrit: "Lagna", symbol: "Asc", color: "#06B6D4", emissive: "#0891B2", orbitRadius: 28, size: 1.45, inclinationDeg: 0 },
};

export const DEFAULT_PLANET_STYLING: PlanetStyling = {
  name: "Planet",
  sanskrit: "Graha",
  symbol: "✦",
  color: "#E2E8F0",
  emissive: "#64748B",
  orbitRadius: 24,
  size: 1.35,
  inclinationDeg: 0,
};

/**
 * Converts a sidereal longitude (0° to 360°) and orbit radius into
 * 3D Cartesian coordinates (x, y, z).
 *
 * Formula:
 *   θ = longitude * (π / 180)
 *   x = R * cos(θ)
 *   z = R * sin(θ)
 *   y = R * sin(inclination * π / 180)
 */
export function longitudeToCartesian(
  longitudeDeg: number,
  radius: number,
  inclinationDeg: number = 0,
): [number, number, number] {
  const theta = (longitudeDeg * Math.PI) / 180;
  const incRad = (inclinationDeg * Math.PI) / 180;

  const x = radius * Math.cos(theta);
  const z = radius * Math.sin(theta);
  const y = radius * Math.sin(incRad);

  return [x, y, z];
}

/**
 * Returns the Cartesian coordinates for all house cusp endpoints.
 */
export function houseCuspsToCartesian(
  cusps: number[],
  radius: number = 32,
): Array<{ house: number; longitude: number; point: [number, number, number] }> {
  return cusps.slice(0, 12).map((longitude, index) => ({
    house: index + 1,
    longitude,
    point: longitudeToCartesian(longitude, radius, 0),
  }));
}

/**
 * Returns full 3D positioning and styling for each planet in a chart.
 */
export interface CelestialPlanetPosition {
  planet: ChartPlanet;
  styling: PlanetStyling;
  position: [number, number, number];
  orbitRadius: number;
}

export function computePlanetPositions(
  planets: ChartPlanet[],
): CelestialPlanetPosition[] {
  return planets.map((planet) => {
    const styling = PLANET_STYLING[planet.name] ?? {
      ...DEFAULT_PLANET_STYLING,
      name: planet.name,
    };
    const position = longitudeToCartesian(
      planet.longitude,
      styling.orbitRadius,
      styling.inclinationDeg,
    );
    return {
      planet,
      styling,
      position,
      orbitRadius: styling.orbitRadius,
    };
  });
}
