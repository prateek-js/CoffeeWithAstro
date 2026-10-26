import { HOUSE_HOTSPOT_POINTS, HOUSE_POSITIONS } from "@/components/chart/NorthIndianChart";
import { PlanetGlyph } from "@/components/chart/PlanetGlyph";
import type { ChartPlanet } from "@/types/chart";

const PLANET_ICON_SIZE = 15;
const PLANET_ROW_PITCH = 16;

export interface JaiminiSignChartProps {
  /** Grahas with their Jaimini karaka role in `chara_karaka`. */
  planets: ChartPlanet[];
  lagnaSignIndex: number;
  karakamsaSignIndex?: number | null;
  /** Sign in the top cell; defaults to the Lagna. Pass the Karakamsa sign for the Karakamsa Lagna chart. */
  originSignIndex?: number;
  selectedSign?: number | null;
  /** Signs aspected by the selected sign (rashi drishti). */
  aspectedSigns?: ReadonlySet<number>;
  onSelectSign?: (signIndex: number) => void;
}

/**
 * Sign-based chart for Jaimini in the North Indian layout used for Parashari:
 * the Lagna sign fills the top cell and the other signs follow anti-clockwise
 * (Jaimini is always whole sign, so house N is simply the Nth sign from the
 * origin). The Karakamsa sign is marked and rashi-drishti targets highlighted;
 * aspects here are neutral (no benefic/malefic colouring).
 */
export function JaiminiSignChart({
  planets,
  lagnaSignIndex,
  karakamsaSignIndex = null,
  originSignIndex = lagnaSignIndex,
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
        viewBox="0 0 300 300"
        role="img"
        aria-label="Jaimini sign chart"
        className="h-full w-full select-none"
        data-testid="jaimini-chart"
      >
        <rect x={0} y={0} width={300} height={300} fill="none" stroke="currentColor" strokeWidth={1} />
        <polygon
          points="150,0 300,150 150,300 0,150"
          fill="none"
          stroke="currentColor"
          strokeWidth={0.75}
        />
        <line x1={0} y1={0} x2={300} y2={300} stroke="currentColor" strokeWidth={0.75} />
        <line x1={300} y1={0} x2={0} y2={300} stroke="currentColor" strokeWidth={0.75} />

        {HOUSE_POSITIONS.map((house) => {
          const signIndex = (originSignIndex + house.number - 1) % 12;
          const hotspot = HOUSE_HOTSPOT_POINTS[house.number];
          const signPlanets = planetsBySign.get(signIndex) ?? [];
          const isSelected = selectedSign === signIndex;
          const isAspected = aspectedSigns?.has(signIndex) ?? false;
          const isOrigin = house.number === 1;
          const isKarakamsaOrigin = isOrigin && originSignIndex !== lagnaSignIndex;
          const isLagna = signIndex === lagnaSignIndex;
          const isKarakamsa = signIndex === karakamsaSignIndex;

          return (
            <g
              key={house.number}
              data-testid={`jaimini-sign-${signIndex}`}
              onClick={() => onSelectSign?.(signIndex)}
            >
              <polygon
                points={hotspot}
                fill={isSelected ? "currentColor" : "transparent"}
                opacity={isSelected ? 0.12 : undefined}
                className={onSelectSign ? "hover:fill-primary/5 transition-colors cursor-pointer" : ""}
              />
              {isAspected && (
                <polygon
                  points={hotspot}
                  className="fill-primary/25"
                  pointerEvents="none"
                  data-testid={`jaimini-sign-${signIndex}-aspected`}
                />
              )}
              {isOrigin && (
                <text
                  x={house.labelX}
                  y={house.labelY - 26}
                  textAnchor="middle"
                  className="fill-current text-[7px] font-bold uppercase tracking-wider opacity-60 pointer-events-none"
                  data-testid={isKarakamsaOrigin ? "jaimini-origin-karakamsa-marker" : "jaimini-lagna-marker"}
                >
                  {isKarakamsaOrigin ? "KL" : "Lagna"}
                </text>
              )}
              {isLagna && !isOrigin && (
                <text
                  x={house.labelX - 14}
                  y={house.labelY - 10}
                  textAnchor="middle"
                  className="fill-current text-[7px] font-bold opacity-60 pointer-events-none"
                  data-testid="jaimini-lagna-marker"
                >
                  Asc
                </text>
              )}
              {isKarakamsa && !isKarakamsaOrigin && (
                <text
                  x={house.labelX + 14}
                  y={house.labelY - 10}
                  textAnchor="middle"
                  className="fill-primary text-[8px] font-bold pointer-events-none"
                  data-testid="jaimini-karakamsa-marker"
                >
                  KM
                </text>
              )}
              <text
                x={house.labelX}
                y={house.labelY - 10}
                textAnchor="middle"
                className="fill-current text-[9.5px] font-bold opacity-75 pointer-events-none"
              >
                {signIndex + 1}
              </text>
              {signPlanets.map((planet, index) => (
                <PlanetGlyph
                  key={planet.name}
                  planet={planet}
                  x={house.labelX}
                  y={house.labelY + index * PLANET_ROW_PITCH}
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
