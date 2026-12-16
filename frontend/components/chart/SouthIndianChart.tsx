import { useState } from "react";

import { computeAspectArrow } from "@/lib/chart-arrows";
import { SIGN_NAMES, type ChartPlanet } from "@/types/chart";
import type { AspectNature, HouseAspectNature, HouseAspectCounts } from "@/lib/drishti";

import { PlanetGlyph } from "./PlanetGlyph";
import { PlanetHoverCard } from "./PlanetHoverCard";

const PLANET_ICON_SIZE = 16;
const PLANET_ROW_PITCH = 17;

/**
 * South Indian style birth chart: a fixed 4x4 grid where each cell is
 * permanently assigned to one zodiac sign.
 */

export interface SignCellPosition {
  signIndex: number;
  row: number;
  col: number;
}

export const SIGN_CELL_POSITIONS: SignCellPosition[] = [
  { signIndex: 0, row: 0, col: 1 }, // Aries
  { signIndex: 1, row: 0, col: 2 }, // Taurus
  { signIndex: 2, row: 0, col: 3 }, // Gemini
  { signIndex: 3, row: 1, col: 3 }, // Cancer
  { signIndex: 4, row: 2, col: 3 }, // Leo
  { signIndex: 5, row: 3, col: 3 }, // Virgo
  { signIndex: 6, row: 3, col: 2 }, // Libra
  { signIndex: 7, row: 3, col: 1 }, // Scorpio
  { signIndex: 8, row: 3, col: 0 }, // Sagittarius
  { signIndex: 9, row: 2, col: 0 }, // Capricorn
  { signIndex: 10, row: 1, col: 0 }, // Aquarius
  { signIndex: 11, row: 0, col: 0 }, // Pisces
];

export const CELL_SIZE = 100;
const GRID_LINE_COORDS = [0, 100, 200, 300, 400];

/** Horizontal nudge (SVG units) so a transit glyph never lands exactly on top of a natal glyph in the same cell. */
const TRANSIT_COLUMN_OFFSET = 19;

function groupPlanetsBySign(
  planets: ChartPlanet[],
): Map<number, ChartPlanet[]> {
  const grouped = new Map<number, ChartPlanet[]>();
  for (const planet of planets) {
    const existing = grouped.get(planet.sign_index) ?? [];
    existing.push(planet);
    grouped.set(planet.sign_index, existing);
  }
  return grouped;
}

function centerForHouse(houseNumber: number, ascSignIndex: number): { x: number; y: number } {
  const signIndex = ((houseNumber - 1 + ascSignIndex) % 12 + 12) % 12;
  const cell = SIGN_CELL_POSITIONS.find((c) => c.signIndex === signIndex);
  if (!cell) return { x: 200, y: 200 };
  return { x: cell.col * CELL_SIZE + CELL_SIZE / 2, y: cell.row * CELL_SIZE + CELL_SIZE / 2 };
}

/** Arrow from `sourceHouse`'s center to `targetHouse`'s center (arrowhead at the target), with an "×N" badge when several aspects share the other house. */
function renderAspectArrow(
  sourceHouse: number,
  targetHouse: number,
  nature: AspectNature,
  count: number,
  ascSignIndex: number,
  parallelOffset = 0,
  keySuffix?: string,
) {
  const source = centerForHouse(sourceHouse, ascSignIndex);
  const target = centerForHouse(targetHouse, ascSignIndex);
  const arrow = computeAspectArrow(source.x, source.y, target.x, target.y, { parallelOffset });
  const colorClass = nature === "positive" ? "text-success" : "text-danger";
  const testId = keySuffix
    ? `south-aspect-arrow-${sourceHouse}-${targetHouse}-${keySuffix}`
    : `south-aspect-arrow-${sourceHouse}-${targetHouse}`;

  return (
    <g
      key={`${sourceHouse}-${targetHouse}${keySuffix ? `-${keySuffix}` : ""}`}
      data-testid={testId}
      className={colorClass}
    >
      <line
        x1={arrow.x1}
        y1={arrow.y1}
        x2={arrow.x2}
        y2={arrow.y2}
        stroke="currentColor"
        strokeWidth={1.5}
        strokeOpacity={0.85}
      />
      <polygon points={arrow.arrowheadPoints} fill="currentColor" fillOpacity={0.85} />
      {count > 1 && (
        <>
          <circle
            cx={arrow.badgeX}
            cy={arrow.badgeY}
            r={7}
            className="fill-surface"
            stroke="currentColor"
            strokeWidth={0.75}
          />
          <text
            x={arrow.badgeX}
            y={arrow.badgeY + 2.5}
            textAnchor="middle"
            fill="currentColor"
            className="text-[7px] font-bold"
          >
            ×{count}
          </text>
        </>
      )}
    </g>
  );
}

export interface SouthIndianChartProps {
  planets: ChartPlanet[];
  onSelectHouse?: (houseNumber: number) => void;
  selectedHouse?: number | null;
  /** Houses that cast a drishti aspect onto `selectedHouse`, keyed by house number, with the aspect's benefic/malefic/mixed nature. */
  aspectedHouses?: Map<number, HouseAspectNature>;
  /** Number of distinct planets casting from each source house in `aspectedHouses`, for the arrow's "×N" badge. */
  aspectCounts?: Map<number, number>;
  /** Detailed breakdown of positive & negative aspect counts per house, allowing simultaneous rendering of both rays. */
  houseAspectPairs?: Map<number, HouseAspectCounts>;
  /** "outgoing": arrows run selected house -> each `aspectedHouses` entry (Cast). "incoming": each entry -> selected house (Received). */
  aspectDirection?: "outgoing" | "incoming";
  /** TASK-034: today's transit planets (natal-houses attached) rendered below the natal glyphs with the transit variant. */
  transitPlanets?: ChartPlanet[];
  /** Sign index (0 = Aries) of house 1; overrides the Ascendant planet's sign when the chart is rotated to another house. */
  ascSignIndex?: number | null;
  /** Hide precision-bearing hover details for reduced public chart snapshots. */
  showPlanetHoverDetails?: boolean;
}

export function SouthIndianChart({
  planets,
  onSelectHouse,
  selectedHouse,
  aspectedHouses,
  aspectCounts,
  houseAspectPairs,
  aspectDirection = "outgoing",
  transitPlanets,
  ascSignIndex: ascSignIndexOverride,
  showPlanetHoverDetails = true,
}: SouthIndianChartProps) {
  const planetsBySign = groupPlanetsBySign(planets);
  const transitPlanetsBySign = groupPlanetsBySign(transitPlanets ?? []);

  const [hoveredPlanet, setHoveredPlanet] = useState<{
    planet: ChartPlanet;
    coords: { x: number; y: number };
    variant?: "natal" | "transit";
  } | null>(null);

  const handlePlanetHover = (
    planet: ChartPlanet | null,
    coords: { x: number; y: number } | null,
    variant?: "natal" | "transit",
  ) => {
    if (planet && coords) {
      setHoveredPlanet({ planet, coords, variant });
    } else {
      setHoveredPlanet(null);
    }
  };

  // Find the Ascendant's sign index to map signs to houses
  const ascendantPlanet = planets.find((p) => p.name === "Ascendant");
  const ascSignIndex = ascSignIndexOverride === undefined
    ? (ascendantPlanet ? ascendantPlanet.sign_index : 0)
    : ascSignIndexOverride;
  const ascendantUnset = ascSignIndex === null;
  const layoutAscSignIndex = ascSignIndex ?? 0;

  return (
    <div
      className="relative h-full w-full select-none"
      data-testid="south-indian-chart-wrapper"
      data-ascendant-unset={ascendantUnset ? "true" : undefined}
      onMouseLeave={() => setHoveredPlanet(null)}
    >
      <svg
        viewBox="0 0 400 400"
        role="img"
        aria-label="South Indian birth chart"
        className="h-full w-full select-none"
        data-testid="south-indian-chart"
      >
        {/* Outer square */}
        <rect
          x={0}
          y={0}
          width={400}
          height={400}
          fill="none"
          stroke="currentColor"
          strokeWidth={1}
        />

        {/* Outer ring cell borders (skip the empty 2x2 center) */}
        {GRID_LINE_COORDS.map((coord) => (
          <g key={`grid-${coord}`}>
            <line
              x1={coord}
              y1={0}
              x2={coord}
              y2={100}
              stroke="currentColor"
              strokeWidth={0.75}
            />
            <line
              x1={coord}
              y1={300}
              x2={coord}
              y2={400}
              stroke="currentColor"
              strokeWidth={0.75}
            />
            <line
              x1={0}
              y1={coord}
              x2={100}
              y2={coord}
              stroke="currentColor"
              strokeWidth={0.75}
            />
            <line
              x1={300}
              y1={coord}
              x2={400}
              y2={coord}
              stroke="currentColor"
              strokeWidth={0.75}
            />
          </g>
        ))}

        {SIGN_CELL_POSITIONS.map((cell) => {
          const signPlanets = planetsBySign.get(cell.signIndex) ?? [];
          const centerX = cell.col * CELL_SIZE + CELL_SIZE / 2;
          const centerY = cell.row * CELL_SIZE + CELL_SIZE / 2;

          // Calculate house number for this sign cell
          const houseNumber = ((cell.signIndex - layoutAscSignIndex + 12) % 12) + 1;
          const isSelected = selectedHouse === houseNumber;
          const aspectNature = aspectedHouses?.get(houseNumber);

          return (
            <g
              key={cell.signIndex}
              data-testid={`south-sign-${cell.signIndex}`}
              onClick={() => onSelectHouse?.(houseNumber)}
            >
              {/* Click hotspot and highlight overlay */}
              <rect
                x={cell.col * CELL_SIZE}
                y={cell.row * CELL_SIZE}
                width={CELL_SIZE}
                height={CELL_SIZE}
                fill={isSelected ? "currentColor" : "transparent"}
                opacity={isSelected ? 0.12 : undefined}
                className="hover:fill-primary/5 transition-colors cursor-pointer"
              />
              {aspectNature && (
                <rect
                  x={cell.col * CELL_SIZE}
                  y={cell.row * CELL_SIZE}
                  width={CELL_SIZE}
                  height={CELL_SIZE}
                  className={
                    aspectNature === "mixed"
                      ? "fill-amber-500/25"
                      : aspectNature === "positive"
                        ? "fill-success/30"
                        : "fill-danger/30"
                  }
                  pointerEvents="none"
                  data-testid={`south-sign-${cell.signIndex}-aspect-${aspectNature}`}
                />
              )}

              {!ascendantUnset && houseNumber === 1 && (
                <line
                  x1={cell.col * CELL_SIZE}
                  y1={cell.row * CELL_SIZE + 22}
                  x2={cell.col * CELL_SIZE + 22}
                  y2={cell.row * CELL_SIZE}
                  stroke="currentColor"
                  strokeWidth={1.25}
                  pointerEvents="none"
                  data-testid="south-lagna-marker"
                />
              )}
              <text
                x={cell.col * CELL_SIZE + 6}
                y={cell.row * CELL_SIZE + 12}
                className="fill-current text-[8px] font-semibold opacity-50 pointer-events-none"
                data-testid={`south-house-label-${cell.signIndex}`}
              >
                {ascendantUnset ? "" : houseNumber}
              </text>
              <text
                x={centerX}
                y={centerY - 30}
                textAnchor="middle"
                className="fill-current text-[9.5px] font-bold opacity-75 pointer-events-none"
              >
                {SIGN_NAMES[cell.signIndex]}
              </text>
              {signPlanets.map((planet, index) => (
                <PlanetGlyph
                  key={planet.name}
                  planet={planet}
                  x={centerX}
                  y={centerY - 10 + index * PLANET_ROW_PITCH}
                  size={PLANET_ICON_SIZE}
                  allPlanets={planets}
                  showPrecision={showPlanetHoverDetails}
                  onHover={(p, coords) => handlePlanetHover(p, coords, "natal")}
                />
              ))}
              {(transitPlanetsBySign.get(cell.signIndex) ?? []).map((planet, index) => (
                <PlanetGlyph
                  key={`transit-${planet.name}`}
                  planet={planet}
                  variant="transit"
                  x={centerX + TRANSIT_COLUMN_OFFSET}
                  y={
                    centerY - 10 +
                    (signPlanets.length + index) * PLANET_ROW_PITCH
                  }
                  size={PLANET_ICON_SIZE}
                  allPlanets={transitPlanets ?? planets}
                  showPrecision={showPlanetHoverDetails}
                  onHover={(p, coords) => handlePlanetHover(p, coords, "transit")}
                />
              ))}
            </g>
          );
        })}

        {selectedHouse !== null && selectedHouse !== undefined && aspectedHouses && aspectedHouses.size > 0 && (
          <g pointerEvents="none">
            {Array.from(aspectedHouses.entries()).map(([otherHouse, nature]) => {
              const sourceH = aspectDirection === "incoming" ? otherHouse : selectedHouse;
              const targetH = aspectDirection === "incoming" ? selectedHouse : otherHouse;
              const pair = houseAspectPairs?.get(otherHouse);

              if (pair && pair.positiveCount > 0 && pair.negativeCount > 0) {
                return (
                  <g key={`${sourceH}-${targetH}`} data-testid={`south-aspect-arrow-${sourceH}-${targetH}`}>
                    {renderAspectArrow(sourceH, targetH, "positive", pair.positiveCount, layoutAscSignIndex, -4.5, "positive")}
                    {renderAspectArrow(sourceH, targetH, "negative", pair.negativeCount, layoutAscSignIndex, 4.5, "negative")}
                  </g>
                );
              }

              if (nature === "mixed") {
                return (
                  <g key={`${sourceH}-${targetH}`} data-testid={`south-aspect-arrow-${sourceH}-${targetH}`}>
                    {renderAspectArrow(sourceH, targetH, "positive", 1, layoutAscSignIndex, -4.5, "positive")}
                    {renderAspectArrow(sourceH, targetH, "negative", 1, layoutAscSignIndex, 4.5, "negative")}
                  </g>
                );
              }

              const count = pair ? (pair.positiveCount > 0 ? pair.positiveCount : pair.negativeCount) : (aspectCounts?.get(otherHouse) ?? 1);
              return renderAspectArrow(sourceH, targetH, nature, count, layoutAscSignIndex, 0);
            })}
          </g>
        )}
      </svg>

      {hoveredPlanet && showPlanetHoverDetails && (
        <PlanetHoverCard
          planet={hoveredPlanet.planet}
          x={hoveredPlanet.coords.x}
          y={hoveredPlanet.coords.y}
          viewBoxWidth={400}
          viewBoxHeight={400}
          allPlanets={hoveredPlanet.variant === "transit" ? (transitPlanets ?? planets) : planets}
          variant={hoveredPlanet.variant}
        />
      )}
    </div>
  );
}
