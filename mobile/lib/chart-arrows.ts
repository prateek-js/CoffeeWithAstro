/**
 * SVG arrow geometry for drishti aspect lines connecting an aspecting
 * house's center to the currently selected (target) house's center.
 *
 * Mirrors `frontend/lib/chart-arrows.ts` exactly; keep both in sync. Both
 * `NorthIndianChartNative` and `SouthIndianChartNative` share this: the line
 * is pulled back from each center (`startPad`/`endPad`) so it doesn't run
 * through a house's sign/planet labels, and the arrowhead is a hand-rolled
 * triangle rather than an SVG `<marker>`, since `react-native-svg` has no
 * `<marker>` support.
 */

export interface AspectArrowGeometry {
  /** Line start, pulled back from the source center. */
  x1: number;
  y1: number;
  /** Line end, pulled back from the target center to leave room for the arrowhead. */
  x2: number;
  y2: number;
  /** 3-point triangle (as an SVG `points` string) for the arrowhead at the target end. */
  arrowheadPoints: string;
  /** Anchor for an optional multi-aspect count badge, partway from source to target. */
  badgeX: number;
  badgeY: number;
}

export interface AspectArrowOptions {
  /** Distance to pull the line start back from the source center. */
  startPad?: number;
  /** Distance from the target center to the arrowhead's tip. */
  endPad?: number;
  /** Length of the arrowhead triangle along the line. */
  headLength?: number;
  /** Width of the arrowhead triangle's base. */
  headWidth?: number;
  /** Fraction of the source-to-target distance where the count badge sits (0-1). */
  badgeFraction?: number;
  /** Parallel offset in pixels perpendicular to the arrow direction (positive shifts right, negative shifts left). */
  parallelOffset?: number;
}

export function computeAspectArrow(
  sourceX: number,
  sourceY: number,
  targetX: number,
  targetY: number,
  {
    startPad = 18,
    endPad = 20,
    headLength = 9,
    headWidth = 7,
    badgeFraction = 0.32,
    parallelOffset = 0,
  }: AspectArrowOptions = {},
): AspectArrowGeometry {
  const dx = targetX - sourceX;
  const dy = targetY - sourceY;
  const distance = Math.hypot(dx, dy) || 1;
  const ux = dx / distance;
  const uy = dy / distance;
  const perpX = -uy;
  const perpY = ux;

  const sX = sourceX + perpX * parallelOffset;
  const sY = sourceY + perpY * parallelOffset;
  const tX = targetX + perpX * parallelOffset;
  const tY = targetY + perpY * parallelOffset;

  const x1 = sX + ux * startPad;
  const y1 = sY + uy * startPad;

  const tipX = tX - ux * endPad;
  const tipY = tY - uy * endPad;
  const baseX = tipX - ux * headLength;
  const baseY = tipY - uy * headLength;

  const baseLeftX = baseX + perpX * (headWidth / 2);
  const baseLeftY = baseY + perpY * (headWidth / 2);
  const baseRightX = baseX - perpX * (headWidth / 2);
  const baseRightY = baseY - perpY * (headWidth / 2);

  return {
    x1,
    y1,
    x2: baseX,
    y2: baseY,
    arrowheadPoints: `${tipX},${tipY} ${baseLeftX},${baseLeftY} ${baseRightX},${baseRightY}`,
    badgeX: sX + dx * badgeFraction,
    badgeY: sY + dy * badgeFraction,
  };
}
