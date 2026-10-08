// Verbatim copy of frontend/lib/transit-interpretation.ts - keep in sync.
/**
 * Typed access to the dual-lens interpretation text.
 *
 * Content lives in `transit-content.json` as
 * `planets[planet][houseNumber][lens]`, where `lens` is `lagna` (physical,
 * external effects) or `moon` (emotional, internal effects), plus the two
 * conflict-resolution strings used when the lenses disagree.
 */

import content from "@/lib/transit-content.json";
import type { TransitConflict, TransitLens, TransitPlanetKey } from "@/lib/transit-lenses";

export interface TransitContentCell {
  lagna: string;
  moon: string;
}

export interface TransitContent {
  schemaVersion: number;
  lenses: Record<TransitLens, string>;
  conflicts: Record<TransitConflict, string>;
  planets: Record<TransitPlanetKey, Record<string, TransitContentCell>>;
}

export const TRANSIT_CONTENT: TransitContent = content as TransitContent;

export function getTransitInterpretation(
  planet: TransitPlanetKey,
  house: number,
  lens: TransitLens,
): string {
  return TRANSIT_CONTENT.planets[planet]?.[String(house)]?.[lens] ?? "";
}

export function getConflictText(conflict: TransitConflict): string {
  return TRANSIT_CONTENT.conflicts[conflict];
}
