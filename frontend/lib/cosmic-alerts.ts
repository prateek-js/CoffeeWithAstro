/**
 * Pure logic behind the dashboard's "Cosmic Sky" card (BUG-018): the four
 * radar tiles for the current sky, plus re-exports of the personalised
 * alert logic, which lives in `cosmic-alerts-core.ts` (verbatim-ported to
 * mobile as `mobile/lib/cosmic-alerts-core.ts`).
 */

import type { PlanetaryPosition } from "@/lib/moon-transit-engine";
import { computeVedicDignity } from "@/lib/planet-status";

export {
  buildCosmicAlerts,
  capitalize,
  formatCountdown,
  ordinal,
  type AlertTone,
  type CosmicAlert,
} from "@/lib/cosmic-alerts-core";

export const SIGN_SANSKRIT = [
  "Mesha", "Vrishabha", "Mithuna", "Karka", "Simha", "Kanya",
  "Tula", "Vrischika", "Dhanu", "Makara", "Kumbha", "Meena",
] as const;

// ---------------------------------------------------------------------------
// Radar tiles
// ---------------------------------------------------------------------------

export interface RadarCard {
  name: string;
  glyph: string;
  label: string;
  tone: "primary" | "accent";
  title: string;
  detail: string;
}

const RADAR_BODIES = [
  { name: "Sun", glyph: "☉", label: "Solar Pulse", tone: "primary" },
  { name: "Moon", glyph: "☽", label: "Lunar Flow", tone: "accent" },
  { name: "Jupiter", glyph: "♃", label: "Expansion", tone: "primary" },
  { name: "Saturn", glyph: "♄", label: "Discipline", tone: "accent" },
] as const;

const DIGNITY_LABELS = {
  exalted: "Exalted",
  debilitated: "Debilitated",
  moolatrikona: "Moolatrikona",
  own: "Own sign",
  neutral: null,
} as const;

export function buildRadarCards(positions: readonly PlanetaryPosition[]): RadarCard[] {
  return RADAR_BODIES.flatMap((body) => {
    const p = positions.find((position) => position.name === body.name);
    if (!p) return [];
    const dignity = DIGNITY_LABELS[computeVedicDignity(p.name, p.signIndex, p.degreeInSign)];
    const detail = [
      `${Math.floor(p.degreeInSign)}° ${p.nakshatraName} (pada ${p.pada})`,
      dignity,
      p.isRetrograde ? "Retrograde" : null,
    ]
      .filter(Boolean)
      .join(" · ");
    return [
      {
        ...body,
        title: `${p.name} in ${p.signName} (${SIGN_SANSKRIT[p.signIndex]})`,
        detail,
      },
    ];
  });
}
