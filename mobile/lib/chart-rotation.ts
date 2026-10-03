/**
 * Bhava-chart rotation: re-orient a chart so any house counts as the Lagna
 * (house 1). Purely a view transform — nothing is recomputed server-side, and
 * the natal Ascendant planet keeps its real sign; only house numbering and the
 * sign that labels each house shift. Mirrors `frontend/lib/chart-rotation.ts`;
 * keep both in sync.
 */

import type { ChartPlanet } from "@/types/chart";

export const DEFAULT_LAGNA_HOUSE = 1;

export interface RotatedChart {
  planets: ChartPlanet[];
  /** Sign index (0 = Aries) of the house now acting as house 1. */
  ascSignIndex: number;
}

/** Natal Ascendant sign index; 0 when the chart carries no Ascendant entry. */
export function natalAscSignIndex(planets: ChartPlanet[]): number {
  return planets.find((p) => p.name === "Ascendant")?.sign_index ?? 0;
}

/** Sign index (0-11) that occupies `house` in the natal chart. */
export function signIndexOfHouse(natalAscSign: number, house: number): number {
  return (((natalAscSign + house - 1) % 12) + 12) % 12;
}

/** House number of a natal `house` after re-counting from `originHouse` as house 1. */
export function rotatedHouseNumber(house: number, originHouse: number): number {
  return ((((house - originHouse) % 12) + 12) % 12) + 1;
}

/**
 * Renumber every planet's `house_number` so `originHouse` becomes house 1.
 * `originHouse` of 1 returns the chart unchanged.
 */
export function rotateChart(
  planets: ChartPlanet[],
  originHouse: number,
): RotatedChart {
  const natalAsc = natalAscSignIndex(planets);
  if (originHouse === DEFAULT_LAGNA_HOUSE) {
    return { planets, ascSignIndex: natalAsc };
  }
  return {
    planets: planets.map((planet) => ({
      ...planet,
      house_number: rotatedHouseNumber(planet.house_number, originHouse),
    })),
    ascSignIndex: signIndexOfHouse(natalAsc, originHouse),
  };
}
