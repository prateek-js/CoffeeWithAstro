import { Fragment } from "react";
import Svg, { Line, Polygon, Rect, Text as SvgText } from "react-native-svg";

import { planetAbbreviation, type ChartPlanet } from "@/types/chart";

/**
 * North Indian style birth chart, ported from
 * `frontend/components/chart/NorthIndianChart.tsx` to `react-native-svg`.
 *
 * A fixed 12-house diamond layout where house 1 (Lagna) always occupies the
 * top cell and the remaining houses follow clockwise — signs move, houses
 * stay put. Drawn as a 3x3 outer grid (300x300 viewBox, 100-unit cells)
 * whose four corner cells are each split by a diagonal into two triangular
 * houses, and whose four edge-middle cells each hold a single house. The
 * center cell is left empty, matching the traditional chart's blank middle.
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

export interface NorthIndianChartNativeProps {
  planets: ChartPlanet[];
  onSelectHouse?: (houseNumber: number) => void;
  selectedHouse?: number | null;
}

// Tap-hotspot geometry per house — mirrors the web version's `renderHotspot`
// in `frontend/components/chart/NorthIndianChart.tsx` (300x300 viewBox,
// 100-unit cells, corner cells split by diagonals).
const HOUSE_HOTSPOTS: Record<number, { x: number; y: number; width: number; height: number } | { points: string }> = {
  1: { x: 100, y: 0, width: 100, height: 100 },
  2: { points: "200,0 300,0 200,100" },
  3: { points: "300,0 300,100 200,100" },
  4: { x: 200, y: 100, width: 100, height: 100 },
  5: { points: "200,200 300,200 300,300" },
  6: { points: "200,200 200,300 300,300" },
  7: { x: 100, y: 200, width: 100, height: 100 },
  8: { points: "100,200 100,300 0,300" },
  9: { points: "100,200 0,200 0,300" },
  10: { x: 0, y: 100, width: 100, height: 100 },
  11: { points: "0,0 100,100 0,100" },
  12: { points: "0,0 100,0 100,100" },
};

function renderHotspot(
  houseNumber: number,
  selected: boolean,
  onPress?: () => void,
) {
  const shape = HOUSE_HOTSPOTS[houseNumber];
  if (!shape) return null;
  const commonProps = {
    fill: selected ? "currentColor" : "transparent",
    opacity: selected ? 0.12 : 1,
    onPress,
  };
  return "points" in shape ? (
    <Polygon points={shape.points} {...commonProps} />
  ) : (
    <Rect {...shape} {...commonProps} />
  );
}

export function NorthIndianChartNative({
  planets,
  onSelectHouse,
  selectedHouse,
}: NorthIndianChartNativeProps) {
  const planetsByHouse = groupPlanetsByHouse(planets);

  return (
    <Svg
      viewBox="0 0 300 300"
      width="100%"
      height="100%"
      color="#111827"
      accessibilityLabel="North Indian birth chart"
      testID="north-indian-chart"
    >
      {/* Outer square + 3x3 grid lines */}
      <Rect x={0} y={0} width={300} height={300} fill="none" stroke="currentColor" strokeWidth={1} />
      <Line x1={0} y1={100} x2={300} y2={100} stroke="currentColor" strokeWidth={0.75} />
      <Line x1={0} y1={200} x2={300} y2={200} stroke="currentColor" strokeWidth={0.75} />
      <Line x1={100} y1={0} x2={100} y2={300} stroke="currentColor" strokeWidth={0.75} />
      <Line x1={200} y1={0} x2={200} y2={300} stroke="currentColor" strokeWidth={0.75} />

      {/* Corner diagonals splitting each corner cell into two houses */}
      <Line x1={0} y1={0} x2={100} y2={100} stroke="currentColor" strokeWidth={0.75} />
      <Line x1={300} y1={0} x2={200} y2={100} stroke="currentColor" strokeWidth={0.75} />
      <Line x1={200} y1={200} x2={300} y2={300} stroke="currentColor" strokeWidth={0.75} />
      <Line x1={100} y1={200} x2={0} y2={300} stroke="currentColor" strokeWidth={0.75} />

      {HOUSE_POSITIONS.map((house) => {
        const housePlanets = planetsByHouse.get(house.number) ?? [];
        return (
          <Fragment key={house.number}>
            {/* Tap hotspot + selection highlight (under the labels/planets) */}
            {renderHotspot(house.number, selectedHouse === house.number, () =>
              onSelectHouse?.(house.number),
            )}
            <SvgText
              x={house.labelX}
              y={house.labelY - 10}
              textAnchor="middle"
              fontSize={7}
              opacity={0.5}
              fill="currentColor"
              testID={`north-house-${house.number}`}
            >
              {house.number}
            </SvgText>
            {housePlanets.map((planet, index) => (
              <SvgText
                key={planet.name}
                x={house.labelX}
                y={house.labelY + index * 9}
                textAnchor="middle"
                fontSize={9}
                fontWeight="600"
                fill="currentColor"
                testID={`planet-${planet.name}`}
              >
                {planetAbbreviation(planet.name)}
                {planet.retrograde ? "(R)" : ""}
              </SvgText>
            ))}
          </Fragment>
        );
      })}
    </Svg>
  );
}
