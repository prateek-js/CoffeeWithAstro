import { Fragment } from "react";
import Svg, { Circle, G, Line, Polygon, Rect, Text as SvgText } from "react-native-svg";

import { computeAspectArrow } from "@/lib/chart-arrows";
import type { ChartPlanet } from "@/types/chart";
import { useTheme } from "@/lib/theme";
import type { HouseAspectNature } from "@/lib/drishti";

import { PlanetGlyphNative } from "./PlanetGlyphNative";

const PLANET_ICON_SIZE = 15;
const PLANET_ROW_PITCH = 16;

/**
 * North Indian style birth chart, ported from
 * `frontend/components/chart/NorthIndianChart.tsx` to `react-native-svg`.
 *
 * A fixed 12-house diamond layout where house 1 (Lagna) always occupies the
 * top cell and the remaining houses follow clockwise — signs move, houses
 * stay put. Drawn as the classical outer square + inner "Kendra Diamond"
 * (connecting the midpoints of each side) + two full corner-to-corner
 * diagonals, which together carve out 4 kite-shaped kendra houses
 * (1, 4, 7, 10) and 8 triangular houses.
 */

interface HousePosition {
  number: number;
  labelX: number;
  labelY: number;
}

// Clockwise from house 1 (top-middle) — identical table to the web version.
const HOUSE_POSITIONS: HousePosition[] = [
  { number: 1, labelX: 150, labelY: 50 },
  { number: 2, labelX: 233, labelY: 33 },
  { number: 3, labelX: 267, labelY: 67 },
  { number: 4, labelX: 250, labelY: 150 },
  { number: 5, labelX: 267, labelY: 233 },
  { number: 6, labelX: 233, labelY: 267 },
  { number: 7, labelX: 150, labelY: 250 },
  { number: 8, labelX: 67, labelY: 267 },
  { number: 9, labelX: 33, labelY: 233 },
  { number: 10, labelX: 50, labelY: 150 },
  { number: 11, labelX: 33, labelY: 67 },
  { number: 12, labelX: 67, labelY: 33 },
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

/** Horizontal nudge (SVG units) so a transit glyph never lands exactly on top of a natal glyph in the same cell — mirrors the web version. */
const TRANSIT_COLUMN_OFFSET = 19;

export interface NorthIndianChartNativeProps {
  planets: ChartPlanet[];
  onSelectHouse?: (houseNumber: number) => void;
  selectedHouse?: number | null;
  /** Houses that cast a drishti aspect onto `selectedHouse`, keyed by house number, with the aspect's benefic/malefic nature. */
  aspectedHouses?: Map<number, HouseAspectNature>;
  /** Number of distinct planets casting from each source house in `aspectedHouses`, for the arrow's "×N" badge. */
  aspectCounts?: Map<number, number>;
  /** TASK-034: today's transit planets (natal-houses attached) rendered below the natal glyphs with the transit variant. */
  transitPlanets?: ChartPlanet[];
}

// Tap-hotspot geometry per house — mirrors the web version's `renderHotspot`
// in `frontend/components/chart/NorthIndianChart.tsx` (300x300 viewBox,
// kite shapes for kendra houses 1/4/7/10, triangles for the rest).
const HOUSE_HOTSPOTS: Record<number, string> = {
  1: "150,0 225,75 150,150 75,75",
  2: "150,0 300,0 225,75",
  3: "300,0 300,150 225,75",
  4: "300,150 225,225 150,150 225,75",
  5: "300,150 300,300 225,225",
  6: "300,300 150,300 225,225",
  7: "150,300 225,225 150,150 75,225",
  8: "150,300 0,300 75,225",
  9: "0,300 0,150 75,225",
  10: "0,150 75,75 150,150 75,225",
  11: "0,150 0,0 75,75",
  12: "0,0 150,0 75,75",
};

function renderHotspot(
  houseNumber: number,
  selected: boolean,
  onPress?: () => void,
) {
  const points = HOUSE_HOTSPOTS[houseNumber];
  if (!points) return null;
  return (
    <Polygon
      points={points}
      fill={selected ? "currentColor" : "transparent"}
      opacity={selected ? 0.12 : 1}
      onPress={onPress}
    />
  );
}

/** Colored glow behind a house that casts a drishti aspect onto the selected house. */
function renderAspectGlow(houseNumber: number, color: string) {
  const points = HOUSE_HOTSPOTS[houseNumber];
  if (!points) return null;
  return <Polygon points={points} fill={color} opacity={0.3} pointerEvents="none" />;
}

function houseCenter(houseNumber: number): { x: number; y: number } {
  const position = HOUSE_POSITIONS.find((house) => house.number === houseNumber);
  return position ? { x: position.labelX, y: position.labelY } : { x: 150, y: 150 };
}

/** Arrow from `sourceHouse`'s center to `targetHouse`'s center (arrowhead at the target), with an "×N" badge when several planets cast from the same source house. */
function renderAspectArrow(
  sourceHouse: number,
  targetHouse: number,
  color: string,
  count: number,
  badgeBackground: string,
) {
  const source = houseCenter(sourceHouse);
  const target = houseCenter(targetHouse);
  const arrow = computeAspectArrow(source.x, source.y, target.x, target.y);

  return (
    <G key={`${sourceHouse}-${targetHouse}`} testID={`north-aspect-arrow-${sourceHouse}-${targetHouse}`}>
      <Line
        x1={arrow.x1}
        y1={arrow.y1}
        x2={arrow.x2}
        y2={arrow.y2}
        stroke={color}
        strokeWidth={1.5}
        strokeOpacity={0.85}
      />
      <Polygon points={arrow.arrowheadPoints} fill={color} fillOpacity={0.85} />
      {count > 1 && (
        <>
          <Circle
            cx={arrow.badgeX}
            cy={arrow.badgeY}
            r={7}
            fill={badgeBackground}
            stroke={color}
            strokeWidth={0.75}
          />
          <SvgText
            x={arrow.badgeX}
            y={arrow.badgeY + 2.5}
            textAnchor="middle"
            fill={color}
            fontSize={7}
            fontWeight="bold"
          >
            ×{count}
          </SvgText>
        </>
      )}
    </G>
  );
}

export function NorthIndianChartNative({
  planets,
  onSelectHouse,
  selectedHouse,
  aspectedHouses,
  aspectCounts,
  transitPlanets,
}: NorthIndianChartNativeProps) {
  const { theme } = useTheme();
  const c = theme.colors;
  const planetsByHouse = groupPlanetsByHouse(planets);
  const transitPlanetsByHouse = groupPlanetsByHouse(transitPlanets ?? []);

  return (
    <Svg
      viewBox="0 0 300 300"
      width="100%"
      height="100%"
      color={c.foreground}
      accessibilityLabel="North Indian birth chart"
      testID="north-indian-chart"
    >
      {/* Outer square */}
      <Rect x={0} y={0} width={300} height={300} fill="none" stroke="currentColor" strokeWidth={1} />

      {/* Kendra diamond (connects the midpoints of each side) */}
      <Polygon points="150,0 300,150 150,300 0,150" fill="none" stroke="currentColor" strokeWidth={0.75} />

      {/* Corner-to-corner diagonals */}
      <Line x1={0} y1={0} x2={300} y2={300} stroke="currentColor" strokeWidth={0.75} />
      <Line x1={300} y1={0} x2={0} y2={300} stroke="currentColor" strokeWidth={0.75} />

      {HOUSE_POSITIONS.map((house) => {
        const housePlanets = planetsByHouse.get(house.number) ?? [];
        const aspectNature = aspectedHouses?.get(house.number);
        return (
          <Fragment key={house.number}>
            {/* Tap hotspot + selection highlight (under the labels/planets) */}
            {renderHotspot(house.number, selectedHouse === house.number, () =>
              onSelectHouse?.(house.number),
            )}
            {aspectNature &&
              renderAspectGlow(house.number, aspectNature === "positive" ? c.success : aspectNature === "mixed" ? c.warning : c.danger)}
            <SvgText
              x={house.labelX}
              y={house.labelY - 10}
              textAnchor="middle"
              fontSize={9.5}
              fontWeight="bold"
              opacity={0.75}
              fill="currentColor"
              testID={`north-house-${house.number}`}
            >
              {house.number}
            </SvgText>
            {housePlanets.map((planet, index) => (
              <PlanetGlyphNative
                key={planet.name}
                planet={planet}
                x={house.labelX}
                y={house.labelY + index * PLANET_ROW_PITCH}
                size={PLANET_ICON_SIZE}
                colors={c}
              />
            ))}
            {(transitPlanetsByHouse.get(house.number) ?? []).map((planet, index) => (
              <PlanetGlyphNative
                key={`transit-${planet.name}`}
                planet={planet}
                variant="transit"
                x={house.labelX + TRANSIT_COLUMN_OFFSET}
                y={
                  house.labelY +
                  (housePlanets.length + index) * PLANET_ROW_PITCH
                }
                size={PLANET_ICON_SIZE}
                colors={c}
              />
            ))}
          </Fragment>
        );
      })}

      {selectedHouse !== null && selectedHouse !== undefined && aspectedHouses && aspectedHouses.size > 0 && (
        <G pointerEvents="none">
          {Array.from(aspectedHouses.entries()).map(([aspectingHouse, nature]) =>
            renderAspectArrow(
              aspectingHouse,
              selectedHouse,
              nature === "positive" ? c.success : nature === "mixed" ? c.warning : c.danger,
              aspectCounts?.get(aspectingHouse) ?? 1,
              c.surface,
            ),
          )}
        </G>
      )}
    </Svg>
  );
}
