import { Fragment } from "react";
import Svg, { Circle, G, Line, Polygon, Rect, Text as SvgText } from "react-native-svg";

import { computeAspectArrow } from "@/lib/chart-arrows";
import { SIGN_NAMES, type ChartPlanet } from "@/types/chart";
import { useTheme } from "@/lib/theme";
import type { HouseAspectNature } from "@/lib/drishti";

import { PlanetGlyphNative } from "./PlanetGlyphNative";

const PLANET_ICON_SIZE = 16;
const PLANET_ROW_PITCH = 17;

/**
 * South Indian style birth chart, ported from
 * `frontend/components/chart/SouthIndianChart.tsx` to `react-native-svg`.
 *
 * A fixed 4x4 grid where each cell is permanently assigned to one zodiac
 * sign (Aries always sits in row 0, column 1) — signs stay put, planets
 * (and the Ascendant marker) move between cells as the chart changes.
 * The center 2x2 sub-grid is unused, matching the traditional chart's blank
 * middle. Drawn as a 400x400 viewBox with 100-unit cells, addressed by
 * `sign_index` (0 = Aries ... 11 = Pisces), not by house number.
 */

interface SignCellPosition {
  signIndex: number;
  row: number;
  col: number;
}

// Clockwise from Aries (row 0, col 1) through Pisces (row 0, col 0) — identical table to the web version.
const SIGN_CELL_POSITIONS: SignCellPosition[] = [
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

const CELL_SIZE = 100;
const GRID_LINE_COORDS = [0, 100, 200, 300, 400];

/** Horizontal nudge (SVG units) so a transit glyph never lands exactly on top of a natal glyph in the same cell — mirrors the web version. */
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

export interface SouthIndianChartNativeProps {
  planets: ChartPlanet[];
  onSelectHouse?: (houseNumber: number) => void;
  selectedHouse?: number | null;
  /** Houses that cast a drishti aspect onto `selectedHouse`, keyed by house number, with the aspect's benefic/malefic nature. */
  aspectedHouses?: Map<number, HouseAspectNature>;
  /** Number of distinct planets casting from each source house in `aspectedHouses`, for the arrow's "×N" badge. */
  aspectCounts?: Map<number, number>;
  /** TASK-034: today's transit planets (natal-houses attached) rendered below the natal glyphs with the transit variant. */
  transitPlanets?: ChartPlanet[];
  /** Sign index (0 = Aries) of house 1; overrides the Ascendant planet's sign when the chart is rotated to another house. */
  ascSignIndex?: number;
}

function centerForHouse(houseNumber: number, ascSignIndex: number): { x: number; y: number } {
  const signIndex = ((houseNumber - 1 + ascSignIndex) % 12 + 12) % 12;
  const cell = SIGN_CELL_POSITIONS.find((c) => c.signIndex === signIndex);
  if (!cell) return { x: 200, y: 200 };
  return { x: cell.col * CELL_SIZE + CELL_SIZE / 2, y: cell.row * CELL_SIZE + CELL_SIZE / 2 };
}

/** Arrow from `sourceHouse`'s center to `targetHouse`'s center (arrowhead at the target), with an "×N" badge when several planets cast from the same source house. */
function renderAspectArrow(
  sourceHouse: number,
  targetHouse: number,
  color: string,
  count: number,
  ascSignIndex: number,
  badgeBackground: string,
) {
  const source = centerForHouse(sourceHouse, ascSignIndex);
  const target = centerForHouse(targetHouse, ascSignIndex);
  const arrow = computeAspectArrow(source.x, source.y, target.x, target.y);

  return (
    <G key={`${sourceHouse}-${targetHouse}`} testID={`south-aspect-arrow-${sourceHouse}-${targetHouse}`}>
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

export function SouthIndianChartNative({
  planets,
  onSelectHouse,
  selectedHouse,
  aspectedHouses,
  aspectCounts,
  transitPlanets,
  ascSignIndex: ascSignIndexOverride,
}: SouthIndianChartNativeProps) {
  const { theme } = useTheme();
  const c = theme.colors;
  const planetsBySign = groupPlanetsBySign(planets);
  const transitPlanetsBySign = groupPlanetsBySign(transitPlanets ?? []);

  // Find the Ascendant's sign index to map signs to houses — same mapping as
  // the web version's `SouthIndianChart.tsx`.
  const ascendantPlanet = planets.find((p) => p.name === "Ascendant");
  const ascSignIndex =
    ascSignIndexOverride ?? (ascendantPlanet ? ascendantPlanet.sign_index : 0);

  return (
    <Svg
      viewBox="0 0 400 400"
      width="100%"
      height="100%"
      color={c.foreground}
      accessibilityLabel="South Indian birth chart"
      testID="south-indian-chart"
    >
      {/* Outer square */}
      <Rect x={0} y={0} width={400} height={400} fill="none" stroke="currentColor" strokeWidth={1} />

      {/* Outer ring cell borders (skip the empty 2x2 center) */}
      {GRID_LINE_COORDS.map((coord) => (
        <Fragment key={`grid-${coord}`}>
          <Line x1={coord} y1={0} x2={coord} y2={100} stroke="currentColor" strokeWidth={0.75} />
          <Line x1={coord} y1={300} x2={coord} y2={400} stroke="currentColor" strokeWidth={0.75} />
          <Line x1={0} y1={coord} x2={100} y2={coord} stroke="currentColor" strokeWidth={0.75} />
          <Line x1={300} y1={coord} x2={400} y2={coord} stroke="currentColor" strokeWidth={0.75} />
        </Fragment>
      ))}

      {SIGN_CELL_POSITIONS.map((cell) => {
        const signPlanets = planetsBySign.get(cell.signIndex) ?? [];
        const centerX = cell.col * CELL_SIZE + CELL_SIZE / 2;
        const centerY = cell.row * CELL_SIZE + CELL_SIZE / 2;
        const houseNumber = ((cell.signIndex - ascSignIndex + 12) % 12) + 1;
        const isSelected = selectedHouse === houseNumber;
        const aspectNature = aspectedHouses?.get(houseNumber);
        return (
          <Fragment key={cell.signIndex}>
            {/* Tap hotspot + selection highlight (under labels/planets) */}
            <Rect
              x={cell.col * CELL_SIZE}
              y={cell.row * CELL_SIZE}
              width={CELL_SIZE}
              height={CELL_SIZE}
              fill={isSelected ? "currentColor" : "transparent"}
              opacity={isSelected ? 0.12 : 1}
              onPress={() => onSelectHouse?.(houseNumber)}
            />
            {aspectNature && (
              <Rect
                x={cell.col * CELL_SIZE}
                y={cell.row * CELL_SIZE}
                width={CELL_SIZE}
                height={CELL_SIZE}
                fill={aspectNature === "positive" ? c.success : aspectNature === "mixed" ? c.warning : c.danger}
                opacity={0.3}
                pointerEvents="none"
              />
            )}
            {houseNumber === 1 && (
              <Line
                x1={cell.col * CELL_SIZE}
                y1={cell.row * CELL_SIZE + 22}
                x2={cell.col * CELL_SIZE + 22}
                y2={cell.row * CELL_SIZE}
                stroke="currentColor"
                strokeWidth={1.25}
                pointerEvents="none"
                testID="south-lagna-marker"
              />
            )}
            <SvgText
              x={cell.col * CELL_SIZE + 6}
              y={cell.row * CELL_SIZE + 12}
              fontSize={8}
              fontWeight="600"
              opacity={0.5}
              fill="currentColor"
              testID={`south-house-label-${cell.signIndex}`}
            >
              {houseNumber}
            </SvgText>
            <SvgText
              x={centerX}
              y={centerY - 30}
              textAnchor="middle"
              fontSize={9.5}
              fontWeight="bold"
              opacity={0.75}
              fill="currentColor"
              testID={`south-sign-${cell.signIndex}`}
            >
              {SIGN_NAMES[cell.signIndex]}
            </SvgText>
            {signPlanets.map((planet, index) => (
              <PlanetGlyphNative
                key={planet.name}
                planet={planet}
                x={centerX}
                y={centerY - 10 + index * PLANET_ROW_PITCH}
                size={PLANET_ICON_SIZE}
                colors={c}
              />
            ))}
            {(transitPlanetsBySign.get(cell.signIndex) ?? []).map((planet, index) => (
              <PlanetGlyphNative
                key={`transit-${planet.name}`}
                planet={planet}
                variant="transit"
                x={centerX + TRANSIT_COLUMN_OFFSET}
                y={
                  centerY - 10 +
                  (signPlanets.length + index) * PLANET_ROW_PITCH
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
              ascSignIndex,
              c.surface,
            ),
          )}
        </G>
      )}
    </Svg>
  );
}
