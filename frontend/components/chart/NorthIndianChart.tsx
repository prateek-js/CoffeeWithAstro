import { planetAbbreviation, type ChartPlanet } from "@/types/chart";

/**
 * North Indian style birth chart: a fixed 12-house diamond layout where
 * house 1 (Lagna) always occupies the top cell and the remaining houses
 * follow clockwise — signs move, houses stay put.
 *
 * Drawn as a 3x3 outer grid (300x300 viewBox, 100-unit cells) whose four
 * corner cells are each split by a diagonal into two triangular houses,
 * and whose four edge-middle cells each hold a single house — the
 * "3x3 outer grid with corner triangles" layout called for in the plan.
 * The center cell is left empty, matching the traditional chart's blank
 * middle.
 */

interface HousePosition {
  number: number;
  labelX: number;
  labelY: number;
}

// Clockwise from house 1 (top-middle). See the component's implementation
// notes for how each centroid was derived from the 3x3 grid + corner
// diagonals below.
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

export interface NorthIndianChartProps {
  planets: ChartPlanet[];
}

export function NorthIndianChart({ planets }: NorthIndianChartProps) {
  const planetsByHouse = groupPlanetsByHouse(planets);

  return (
    <svg
      viewBox="0 0 300 300"
      role="img"
      aria-label="North Indian birth chart"
      className="h-full w-full"
      data-testid="north-indian-chart"
    >
      {/* Outer square + 3x3 grid lines */}
      <rect
        x={0}
        y={0}
        width={300}
        height={300}
        fill="none"
        stroke="currentColor"
        strokeWidth={1}
      />
      <line x1={0} y1={100} x2={300} y2={100} stroke="currentColor" strokeWidth={0.75} />
      <line x1={0} y1={200} x2={300} y2={200} stroke="currentColor" strokeWidth={0.75} />
      <line x1={100} y1={0} x2={100} y2={300} stroke="currentColor" strokeWidth={0.75} />
      <line x1={200} y1={0} x2={200} y2={300} stroke="currentColor" strokeWidth={0.75} />

      {/* Corner diagonals splitting each corner cell into two houses */}
      <line x1={0} y1={0} x2={100} y2={100} stroke="currentColor" strokeWidth={0.75} />
      <line x1={300} y1={0} x2={200} y2={100} stroke="currentColor" strokeWidth={0.75} />
      <line x1={200} y1={200} x2={300} y2={300} stroke="currentColor" strokeWidth={0.75} />
      <line x1={100} y1={200} x2={0} y2={300} stroke="currentColor" strokeWidth={0.75} />

      {HOUSE_POSITIONS.map((house) => {
        const housePlanets = planetsByHouse.get(house.number) ?? [];
        return (
          <g key={house.number} data-testid={`north-house-${house.number}`}>
            <text
              x={house.labelX}
              y={house.labelY - 10}
              textAnchor="middle"
              className="fill-current text-[7px] opacity-50"
            >
              {house.number}
            </text>
            {housePlanets.map((planet, index) => (
              <text
                key={planet.name}
                x={house.labelX}
                y={house.labelY + index * 9}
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
