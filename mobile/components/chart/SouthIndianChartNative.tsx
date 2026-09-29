import { Fragment } from "react";
import Svg, { Line, Rect, Text as SvgText, TSpan } from "react-native-svg";

import { planetAbbreviation, SIGN_NAMES, type ChartPlanet } from "@/types/chart";
import { useTheme } from "@/lib/theme";
import type { AspectNature } from "@/lib/drishti";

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
  aspectedHouses?: Map<number, AspectNature>;
}

export function SouthIndianChartNative({
  planets,
  onSelectHouse,
  selectedHouse,
  aspectedHouses,
}: SouthIndianChartNativeProps) {
  const { theme } = useTheme();
  const c = theme.colors;
  const planetsBySign = groupPlanetsBySign(planets);

  // Find the Ascendant's sign index to map signs to houses — same mapping as
  // the web version's `SouthIndianChart.tsx`.
  const ascendantPlanet = planets.find((p) => p.name === "Ascendant");
  const ascSignIndex = ascendantPlanet ? ascendantPlanet.sign_index : 0;

  return (
    <Svg
      viewBox="0 0 400 400"
      width="100%"
      height="100%"
      color="#111827"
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
                fill={aspectNature === "positive" ? c.success : c.danger}
                opacity={0.3}
                pointerEvents="none"
              />
            )}
            <SvgText
              x={centerX}
              y={centerY - 30}
              textAnchor="middle"
              fontSize={7}
              opacity={0.5}
              fill="currentColor"
              testID={`south-sign-${cell.signIndex}`}
            >
              {SIGN_NAMES[cell.signIndex]}
            </SvgText>
            {signPlanets.map((planet, index) => (
              <SvgText
                key={planet.name}
                x={centerX}
                y={centerY - 10 + index * 9}
                textAnchor="middle"
                fontSize={9}
                fontWeight="600"
                fill="currentColor"
                testID={`planet-${planet.name}`}
              >
                {planetAbbreviation(planet.name)}
                {planet.retrograde ? "(R)" : ""}
                {planet.chara_karaka && (
                  <TSpan
                    fontWeight="bold"
                    fill={planet.chara_karaka === "Atmakaraka" ? c.warning : c.accent}
                  >
                    {planet.chara_karaka === "Atmakaraka" ? " AK" : " AmK"}
                  </TSpan>
                )}
              </SvgText>
            ))}
          </Fragment>
        );
      })}
    </Svg>
  );
}
