import { PlanetGlyph } from "@/components/chart/PlanetGlyph";
import { CELL_SIZE, SIGN_CELL_POSITIONS } from "@/components/chart/SouthIndianChart";
import { SIGN_NAMES, type ChartPlanet } from "@/types/chart";

const PLANET_ICON_SIZE = 16;
const PLANET_ROW_PITCH = 17;
const GRID_LINES = [0, 100, 200, 300, 400];

export interface JaiminiSignChartProps {
  /** Grahas with their Jaimini karaka role in `chara_karaka`. */
  planets: ChartPlanet[];
  lagnaSignIndex: number;
  karakamsaSignIndex?: number | null;
  selectedSign?: number | null;
  /** Signs aspected by the selected sign (rashi drishti). */
  aspectedSigns?: ReadonlySet<number>;
  onSelectSign?: (signIndex: number) => void;
}

/**
 * Sign-based chart for Jaimini: the fixed South Indian grid (each cell is one
 * sign), with the Lagna and Karakamsa signs marked and rashi-drishti targets
 * highlighted. Aspects here are neutral (no benefic/malefic colouring).
 */
export function JaiminiSignChart({
  planets,
  lagnaSignIndex,
  karakamsaSignIndex = null,
  selectedSign = null,
  aspectedSigns,
  onSelectSign,
}: JaiminiSignChartProps) {
  const planetsBySign = new Map<number, ChartPlanet[]>();
  for (const planet of planets) {
    planetsBySign.set(planet.sign_index, [...(planetsBySign.get(planet.sign_index) ?? []), planet]);
  }

  return (
    <div className="relative h-full w-full select-none" data-testid="jaimini-chart-wrapper">
      <svg
        viewBox="0 0 400 400"
        role="img"
        aria-label="Jaimini sign chart"
        className="h-full w-full select-none"
        data-testid="jaimini-chart"
      >
        <rect x={0} y={0} width={400} height={400} fill="none" stroke="currentColor" strokeWidth={1} />
        {GRID_LINES.map((coord) => (
          <g key={`grid-${coord}`}>
            <line x1={coord} y1={0} x2={coord} y2={100} stroke="currentColor" strokeWidth={0.75} />
            <line x1={coord} y1={300} x2={coord} y2={400} stroke="currentColor" strokeWidth={0.75} />
            <line x1={0} y1={coord} x2={100} y2={coord} stroke="currentColor" strokeWidth={0.75} />
            <line x1={300} y1={coord} x2={400} y2={coord} stroke="currentColor" strokeWidth={0.75} />
          </g>
        ))}

        <text
          x={200}
          y={190}
          textAnchor="middle"
          className="fill-current text-[13px] font-serif font-semibold opacity-70 pointer-events-none"
        >
          Jaimini · Rashi
        </text>
        <text
          x={200}
          y={212}
          textAnchor="middle"
          className="fill-current text-[10px] opacity-50 pointer-events-none"
        >
          Lagna {SIGN_NAMES[lagnaSignIndex]}
        </text>

        {SIGN_CELL_POSITIONS.map((cell) => {
          const x = cell.col * CELL_SIZE;
          const y = cell.row * CELL_SIZE;
          const centerX = x + CELL_SIZE / 2;
          const signPlanets = planetsBySign.get(cell.signIndex) ?? [];
          const isSelected = selectedSign === cell.signIndex;
          const isAspected = aspectedSigns?.has(cell.signIndex) ?? false;
          const isLagna = cell.signIndex === lagnaSignIndex;
          const isKarakamsa = cell.signIndex === karakamsaSignIndex;

          return (
            <g
              key={cell.signIndex}
              data-testid={`jaimini-sign-${cell.signIndex}`}
              onClick={() => onSelectSign?.(cell.signIndex)}
            >
              <rect
                x={x}
                y={y}
                width={CELL_SIZE}
                height={CELL_SIZE}
                fill={isSelected ? "currentColor" : "transparent"}
                opacity={isSelected ? 0.12 : undefined}
                className={onSelectSign ? "hover:fill-primary/5 transition-colors cursor-pointer" : ""}
              />
              {isAspected && (
                <rect
                  x={x}
                  y={y}
                  width={CELL_SIZE}
                  height={CELL_SIZE}
                  className="fill-primary/25"
                  pointerEvents="none"
                  data-testid={`jaimini-sign-${cell.signIndex}-aspected`}
                />
              )}
              {isLagna && (
                <line
                  x1={x}
                  y1={y + 22}
                  x2={x + 22}
                  y2={y}
                  stroke="currentColor"
                  strokeWidth={1.25}
                  pointerEvents="none"
                  data-testid="jaimini-lagna-marker"
                />
              )}
              {isKarakamsa && (
                <text
                  x={x + CELL_SIZE - 6}
                  y={y + 12}
                  textAnchor="end"
                  className="fill-primary text-[8px] font-bold pointer-events-none"
                  data-testid="jaimini-karakamsa-marker"
                >
                  KM
                </text>
              )}
              <text
                x={centerX}
                y={y + CELL_SIZE / 2 - 30}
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
                  y={y + CELL_SIZE / 2 - 10 + index * PLANET_ROW_PITCH}
                  size={PLANET_ICON_SIZE}
                  allPlanets={planets}
                />
              ))}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
