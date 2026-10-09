// Verbatim copy of frontend/components/chart/transit/geometry.ts - keep in sync.
import type { MoonTransitDetails, PlanetaryPosition } from "@/lib/moon-transit-engine";
import type {
  TransitLens,
  TransitPlanetAnalytics,
  TransitPlanetKey,
} from "@/lib/transit-lenses";

// North Indian diamond geometry (300 x 300 SVG)
export const NORTH_HOUSE_COORDS: Record<
  number,
  { labelX: number; labelY: number; points: string }
> = {
  1: { labelX: 150, labelY: 75, points: "150,0 225,75 150,150 75,75" },
  2: { labelX: 75, labelY: 38, points: "0,0 150,0 75,75" },
  3: { labelX: 38, labelY: 75, points: "0,150 0,0 75,75" },
  4: { labelX: 75, labelY: 150, points: "0,150 75,75 150,150 75,225" },
  5: { labelX: 38, labelY: 225, points: "0,300 0,150 75,225" },
  6: { labelX: 75, labelY: 262, points: "150,300 0,300 75,225" },
  7: { labelX: 150, labelY: 225, points: "150,300 225,225 150,150 75,225" },
  8: { labelX: 225, labelY: 262, points: "300,300 150,300 225,225" },
  9: { labelX: 262, labelY: 225, points: "300,150 300,300 225,225" },
  10: { labelX: 225, labelY: 150, points: "300,150 225,225 150,150 225,75" },
  11: { labelX: 262, labelY: 75, points: "300,0 300,150 225,75" },
  12: { labelX: 225, labelY: 38, points: "150,0 300,0 225,75" },
};

// South Indian fixed sign grid (400 x 400 SVG)
export const SOUTH_SIGN_GRID = [
  { signIndex: 11, col: 0, row: 0 }, // Pisces
  { signIndex: 0, col: 1, row: 0 }, // Aries
  { signIndex: 1, col: 2, row: 0 }, // Taurus
  { signIndex: 2, col: 3, row: 0 }, // Gemini
  { signIndex: 3, col: 3, row: 1 }, // Cancer
  { signIndex: 4, col: 3, row: 2 }, // Leo
  { signIndex: 5, col: 3, row: 3 }, // Virgo
  { signIndex: 6, col: 2, row: 3 }, // Libra
  { signIndex: 7, col: 1, row: 3 }, // Scorpio
  { signIndex: 8, col: 0, row: 3 }, // Sagittarius
  { signIndex: 9, col: 0, row: 2 }, // Capricorn
  { signIndex: 10, col: 0, row: 1 }, // Aquarius
];

/** Houses the chart shading treats as Shubha (favorable) from the active reference. */
export const SHUBHA_HOUSES: readonly number[] = [1, 3, 6, 7, 10, 11];

/** Polar coordinate helper for the circular wheel */
export function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180.0;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

/** SVG arc path generator for annular sectors */
export function describeArc(
  cx: number,
  cy: number,
  rInner: number,
  rOuter: number,
  startAngle: number,
  endAngle: number,
) {
  const p1 = polarToCartesian(cx, cy, rOuter, startAngle);
  const p2 = polarToCartesian(cx, cy, rOuter, endAngle);
  const p3 = polarToCartesian(cx, cy, rInner, endAngle);
  const p4 = polarToCartesian(cx, cy, rInner, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? "0" : "1";

  return [
    `M ${p1.x} ${p1.y}`,
    `A ${rOuter} ${rOuter} 0 ${largeArc} 1 ${p2.x} ${p2.y}`,
    `L ${p3.x} ${p3.y}`,
    `A ${rInner} ${rInner} 0 ${largeArc} 0 ${p4.x} ${p4.y}`,
    "Z",
  ].join(" ");
}

export interface TransitSignBaselines {
  lagnaSignIndex: number;
  moonSignIndex: number;
}

/** House 1 anchors to the natal Lagna sign (lagna lens) or the natal Moon sign (moon lens). */
export function anchorSignIndex(viewMode: TransitLens, baselines: TransitSignBaselines): number {
  return viewMode === "lagna" ? baselines.lagnaSignIndex : baselines.moonSignIndex;
}

/** House (1-12) a planet occupies in the active lens. */
export function houseInLens(analytics: TransitPlanetAnalytics, viewMode: TransitLens): number {
  return viewMode === "lagna" ? analytics.houseFromLagna : analytics.houseFromMoon;
}

/**
 * House (in the active lens) holding the Chandrashtama sign: the 8th counted
 * from the natal Moon. In the Moon lens that is always house 8. In the Lagna
 * lens house 8 is just the 8th from Lagna, so the Chandrashtama house is only
 * marked while the Moon is actually transiting it.
 */
export function chandrashtamaHouseFor(
  viewMode: TransitLens,
  moon: TransitPlanetAnalytics,
): number | null {
  if (viewMode === "moon") return 8;
  return moon.houseFromMoon === 8 ? moon.houseFromLagna : null;
}

export interface TransitRenderProps {
  viewMode: TransitLens;
  baselines: TransitSignBaselines;
  planets: PlanetaryPosition[];
  moon: MoonTransitDetails;
  analytics: Record<TransitPlanetKey, TransitPlanetAnalytics>;
  inspectedHouse: number;
  /** House to mark as Chandrashtama in the active lens, or null for none (see `chandrashtamaHouseFor`). */
  chandrashtamaHouse: number | null;
  onSelectHouse: (house: number) => void;
  compact?: boolean;
}

/** Groups the nine grahas by the house they occupy in the active lens. */
export function groupPlanetsByHouse(
  planets: readonly PlanetaryPosition[],
  analytics: Record<TransitPlanetKey, TransitPlanetAnalytics>,
  viewMode: TransitLens,
): Map<number, { planet: PlanetaryPosition; analytics: TransitPlanetAnalytics }[]> {
  const map = new Map<number, { planet: PlanetaryPosition; analytics: TransitPlanetAnalytics }[]>();
  for (let h = 1; h <= 12; h++) map.set(h, []);
  for (const planet of planets) {
    const key = planet.name.toLowerCase() as TransitPlanetKey;
    const a = analytics[key];
    if (!a) continue;
    map.get(houseInLens(a, viewMode))?.push({ planet, analytics: a });
  }
  return map;
}

/** Spoken description for a planet's chart mark: BAV, Vedha and Dasha status. */
export function describePlanetMark(a: TransitPlanetAnalytics): string {
  const parts = [`${a.name}${a.isRetrograde ? " (retrograde)" : ""}`];
  if (a.bavScore !== null) parts.push(`Ashtakavarga ${a.bavScore} of 8`);
  if (a.vedha.isBlocked) parts.push("Vedha-blocked");
  if (a.dashaRole === "maha") parts.push("Maha Dasha lord");
  if (a.dashaRole === "antar") parts.push("Antar Dasha lord");
  return parts.join(", ");
}
