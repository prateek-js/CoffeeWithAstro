import { useState } from "react";

import { computeAspectArrow } from "@/lib/chart-arrows";
import type { ChartPlanet } from "@/types/chart";
import type { AspectNature, HouseAspectNature, HouseAspectCounts } from "@/lib/drishti";

import { PlanetGlyph } from "./PlanetGlyph";
import { PlanetHoverCard } from "./PlanetHoverCard";

const PLANET_ICON_SIZE = 15;
const PLANET_ROW_PITCH = 16;

/**
 * North Indian style birth chart: a fixed 12-house diamond layout where
 * house 1 (Lagna) always occupies the top cell and the remaining houses
 * follow anti-clockwise — signs move, houses stay put.
 */

export interface HousePosition {
  number: number;
  labelX: number;
  labelY: number;
}

export const HOUSE_POSITIONS: HousePosition[] = [
  { number: 1, labelX: 150, labelY: 50 },
  { number: 2, labelX: 67, labelY: 33 },     // Top-Left
  { number: 3, labelX: 33, labelY: 67 },     // Left-Top
  { number: 4, labelX: 50, labelY: 150 },    // Left Diamond
  { number: 5, labelX: 33, labelY: 233 },    // Left-Bottom
  { number: 6, labelX: 67, labelY: 267 },    // Bottom-Left
  { number: 7, labelX: 150, labelY: 250 },   // Bottom Diamond
  { number: 8, labelX: 233, labelY: 267 },   // Bottom-Right
  { number: 9, labelX: 267, labelY: 233 },   // Right-Bottom
  { number: 10, labelX: 250, labelY: 150 },  // Right Diamond
  { number: 11, labelX: 267, labelY: 67 },   // Right-Top
  { number: 12, labelX: 233, labelY: 33 },   // Top-Right
];

function groupPlanetsByHouse(
  planets: ChartPlanet[],
): Map<number, ChartPlanet[]> {
  const grouped = new Map<number, ChartPlanet[]>();
  for (const planet of planets) {
    const existing = grouped.get(planet.house_number) ?? [];
    existing.push(planet);
    grouped.set(planet.house_number, existing);
  }
  return grouped;
}

/** Horizontal nudge (SVG units) so a transit glyph never lands exactly on top of a natal glyph in the same cell. */
const TRANSIT_COLUMN_OFFSET = 19;

export const HOUSE_HOTSPOT_POINTS: Record<number, string> = {
  1: "150,0 225,75 150,150 75,75",
  2: "0,0 150,0 75,75",
  3: "0,150 0,0 75,75",
  4: "0,150 75,75 150,150 75,225",
  5: "0,300 0,150 75,225",
  6: "150,300 0,300 75,225",
  7: "150,300 225,225 150,150 75,225",
  8: "300,300 150,300 225,225",
  9: "300,150 300,300 225,225",
  10: "300,150 225,225 150,150 225,75",
  11: "300,0 300,150 225,75",
  12: "150,0 300,0 225,75",
};

function renderHotspot(houseNumber: number, selected: boolean) {
  const points = HOUSE_HOTSPOT_POINTS[houseNumber];
  if (!points) return null;
  return (
    <polygon
      points={points}
      fill={selected ? "currentColor" : "transparent"}
      opacity={selected ? 0.12 : undefined}
      className="hover:fill-primary/5 transition-colors cursor-pointer"
    />
  );
}

/** Colored glow behind a house that casts a drishti aspect onto the selected house. */
function renderAspectGlow(houseNumber: number, nature: HouseAspectNature) {
  const points = HOUSE_HOTSPOT_POINTS[houseNumber];
  if (!points) return null;
  const colorClass =
    nature === "mixed"
      ? "fill-amber-500/25"
      : nature === "positive"
        ? "fill-success/30"
        : "fill-danger/30";
  return (
    <polygon
      points={points}
      className={colorClass}
      pointerEvents="none"
    />
  );
}

function houseCenter(houseNumber: number): { x: number; y: number } {
  const position = HOUSE_POSITIONS.find((house) => house.number === houseNumber);
  return position ? { x: position.labelX, y: position.labelY } : { x: 150, y: 150 };
}

/** Arrow from `sourceHouse`'s center to `targetHouse`'s center (arrowhead at the target), with an "×N" badge when several aspects share the other house. */
function renderAspectArrow(
  sourceHouse: number,
  targetHouse: number,
  nature: AspectNature,
  count: number,
  parallelOffset = 0,
  keySuffix?: string,
) {
  const source = houseCenter(sourceHouse);
  const target = houseCenter(targetHouse);
  const arrow = computeAspectArrow(source.x, source.y, target.x, target.y, { parallelOffset });
  const colorClass = nature === "positive" ? "text-success" : "text-danger";
  const testId = keySuffix
    ? `north-aspect-arrow-${sourceHouse}-${targetHouse}-${keySuffix}`
    : `north-aspect-arrow-${sourceHouse}-${targetHouse}`;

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

export interface NorthIndianChartProps {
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

export function NorthIndianChart({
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
}: NorthIndianChartProps) {
  const planetsByHouse = groupPlanetsByHouse(planets);
  const transitPlanetsByHouse = groupPlanetsByHouse(transitPlanets ?? []);
  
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

  // Vedic charts label the cells with the Zodiac Sign number (1=Aries, 12=Pisces).
  // The top cell (House 1) gets the Ascendant's sign index + 1.
  const ascendantPlanet = planets.find((p) => p.name === "Ascendant");
  const ascSignIndex = ascSignIndexOverride === undefined
    ? (ascendantPlanet ? ascendantPlanet.sign_index : 0)
    : ascSignIndexOverride;
  const ascendantUnset = ascSignIndex === null;
  const layoutAscSignIndex = ascSignIndex ?? 0;

  return (
    <div
      className="relative h-full w-full select-none"
      data-testid="north-indian-chart-wrapper"
      data-ascendant-unset={ascendantUnset ? "true" : undefined}
      onMouseLeave={() => setHoveredPlanet(null)}
    >
      <svg
        viewBox="0 0 300 300"
        role="img"
        aria-label="North Indian birth chart"
        className="h-full w-full select-none"
        data-testid="north-indian-chart"
      >
        {/* Outer square */}
        <rect
          x={0}
          y={0}
          width={300}
          height={300}
          fill="none"
          stroke="currentColor"
          strokeWidth={1}
        />

        {/* Kendra diamond (connects the midpoints of each side) */}
        <polygon
          points="150,0 300,150 150,300 0,150"
          fill="none"
          stroke="currentColor"
          strokeWidth={0.75}
        />

        {/* Corner-to-corner diagonals */}
        <line x1={0} y1={0} x2={300} y2={300} stroke="currentColor" strokeWidth={0.75} />
        <line x1={300} y1={0} x2={0} y2={300} stroke="currentColor" strokeWidth={0.75} />

        {HOUSE_POSITIONS.map((house) => {
          const housePlanets = planetsByHouse.get(house.number) ?? [];
          const isSelected = selectedHouse === house.number;
          const aspectNature = aspectedHouses?.get(house.number);

          // Calculate the Zodiac sign number for this house (1-based index)
          const zodiacSignNumber = ((layoutAscSignIndex + house.number - 1) % 12) + 1;

          return (
            <g
              key={house.number}
              data-testid={`north-house-${house.number}`}
              onClick={() => onSelectHouse?.(house.number)}
            >
              {/* Click hotspot and highlight overlay */}
              {renderHotspot(house.number, isSelected)}
              {aspectNature && (
                <g data-testid={`north-house-${house.number}-aspect-${aspectNature}`}>
                  {renderAspectGlow(house.number, aspectNature)}
                </g>
              )}

              <text
                x={house.labelX}
                y={house.labelY - 10}
                textAnchor="middle"
                className="fill-current text-[9.5px] font-bold opacity-75 pointer-events-none"
              >
                {ascendantUnset ? "" : zodiacSignNumber}
              </text>
              {housePlanets.map((planet, index) => (
                <PlanetGlyph
                  key={planet.name}
                  planet={planet}
                  x={house.labelX}
                  y={house.labelY + index * PLANET_ROW_PITCH}
                  size={PLANET_ICON_SIZE}
                  allPlanets={planets}
                  showPrecision={showPlanetHoverDetails}
                  onHover={(p, coords) => handlePlanetHover(p, coords, "natal")}
                />
              ))}
              {(transitPlanetsByHouse.get(house.number) ?? []).map((planet, index) => (
                <PlanetGlyph
                  key={`transit-${planet.name}`}
                  planet={planet}
                  variant="transit"
                  x={house.labelX + TRANSIT_COLUMN_OFFSET}
                  y={
                    house.labelY +
                    (housePlanets.length + index) * PLANET_ROW_PITCH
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
                  <g key={`${sourceH}-${targetH}`} data-testid={`north-aspect-arrow-${sourceH}-${targetH}`}>
                    {renderAspectArrow(sourceH, targetH, "positive", pair.positiveCount, -4.5, "positive")}
                    {renderAspectArrow(sourceH, targetH, "negative", pair.negativeCount, 4.5, "negative")}
                  </g>
                );
              }

              if (nature === "mixed") {
                return (
                  <g key={`${sourceH}-${targetH}`} data-testid={`north-aspect-arrow-${sourceH}-${targetH}`}>
                    {renderAspectArrow(sourceH, targetH, "positive", 1, -4.5, "positive")}
                    {renderAspectArrow(sourceH, targetH, "negative", 1, 4.5, "negative")}
                  </g>
                );
              }

              const count = pair ? (pair.positiveCount > 0 ? pair.positiveCount : pair.negativeCount) : (aspectCounts?.get(otherHouse) ?? 1);
              return renderAspectArrow(sourceH, targetH, nature, count, 0);
            })}
          </g>
        )}
      </svg>

      {hoveredPlanet && showPlanetHoverDetails && (
        <PlanetHoverCard
          planet={hoveredPlanet.planet}
          x={hoveredPlanet.coords.x}
          y={hoveredPlanet.coords.y}
          viewBoxWidth={300}
          viewBoxHeight={300}
          allPlanets={hoveredPlanet.variant === "transit" ? (transitPlanets ?? planets) : planets}
          variant={hoveredPlanet.variant}
        />
      )}
    </div>
  );
}
