import {
  planetAbbreviation,
  SIGN_NAMES,
  type ChartPlanet,
} from "@/types/chart";

/**
 * South Indian style birth chart: a fixed 4x4 grid where each cell is
 * permanently assigned to one zodiac sign (Aries always sits in row 0,
 * column 1, per the plan's "top-left cell 2,1" wording) — signs stay put,
 * planets (and the Ascendant marker) move between cells as the chart
 * changes. The center 2x2 sub-grid is unused, matching the traditional
 * chart's blank middle.
 *
 * Drawn as a 400x400 viewBox with 100-unit cells. Cells are addressed by
 * `sign_index` (0 = Aries ... 11 = Pisces, matching `SIGN_NAMES`), not by
 * house number — this is what distinguishes it from `NorthIndianChart`.
 */

interface SignCellPosition {
  signIndex: number;
  row: number;
  col: number;
}

// Clockwise from Aries (row 0, col 1) through Pisces (row 0, col 0).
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

export interface SouthIndianChartProps {
  planets: ChartPlanet[];
}

export function SouthIndianChart({ planets }: SouthIndianChartProps) {
  const planetsBySign = groupPlanetsBySign(planets);

  return (
    <svg
      viewBox="0 0 400 400"
      role="img"
      aria-label="South Indian birth chart"
      className="h-full w-full"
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
        return (
          <g
            key={cell.signIndex}
            data-testid={`south-sign-${cell.signIndex}`}
          >
            <text
              x={centerX}
              y={centerY - 30}
              textAnchor="middle"
              className="fill-current text-[7px] opacity-50"
            >
              {SIGN_NAMES[cell.signIndex]}
            </text>
            {signPlanets.map((planet, index) => (
              <text
                key={planet.name}
                x={centerX}
                y={centerY - 10 + index * 9}
                textAnchor="middle"
                className="fill-current text-[9px] font-medium"
                data-testid={`planet-${planet.name}`}
              >
                {planetAbbreviation(planet.name)}
                {planet.retrograde ? "(R)" : ""}
              </text>
            ))}
          </g>
        );
      })}
    </svg>
  );
}
