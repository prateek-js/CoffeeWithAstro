import { useState } from "react";

import { PLANET_ICON_SRC } from "@/lib/planet-icons";
import { planetAbbreviation, type ChartPlanet } from "@/types/chart";

/**
 * Renders one planet inside a North/South Indian chart cell: a real planet
 * icon (TASK-033) when one exists and loads successfully, with the
 * retrograde/chara-karaka markers as a small corner badge; otherwise falls
 * back to the original two-letter text abbreviation (with those same
 * markers inline), exactly as before this feature existed.
 *
 * Shared between `NorthIndianChart.tsx` and `SouthIndianChart.tsx` — unlike
 * the web/mobile duplication elsewhere in this codebase, these two files
 * already live side by side and can share a same-platform subcomponent.
 */
export interface PlanetGlyphProps {
  planet: ChartPlanet;
  /** Center of the icon/text, in the parent SVG's coordinate space. */
  x: number;
  y: number;
  /** Icon side length; ignored in text-fallback mode. */
  size: number;
}

function karakaBadgeClass(karaka: ChartPlanet["chara_karaka"]): string {
  if (karaka === "Atmakaraka") return "fill-warning font-bold";
  if (karaka === "Amatyakaraka") return "fill-accent font-bold";
  return "";
}

function karakaSuffix(karaka: ChartPlanet["chara_karaka"]): string {
  if (karaka === "Atmakaraka") return " AK";
  if (karaka === "Amatyakaraka") return " AmK";
  return "";
}

export function PlanetGlyph({ planet, x, y, size }: PlanetGlyphProps) {
  const [iconFailed, setIconFailed] = useState(false);
  const iconSrc = PLANET_ICON_SRC[planet.name];

  if (!iconSrc || iconFailed) {
    return (
      <text
        x={x}
        y={y + 3}
        textAnchor="middle"
        className="fill-current text-[9px] font-medium pointer-events-none"
        data-testid={`planet-${planet.name}`}
      >
        {planetAbbreviation(planet.name)}
        {planet.retrograde ? "(R)" : ""}
        {planet.chara_karaka && (
          <tspan className={karakaBadgeClass(planet.chara_karaka)}>
            {karakaSuffix(planet.chara_karaka)}
          </tspan>
        )}
      </text>
    );
  }

  const badge = `${planet.retrograde ? "(R)" : ""}${karakaSuffix(planet.chara_karaka).trim()}`;

  return (
    <g data-testid={`planet-${planet.name}`}>
      <image
        href={iconSrc}
        x={x - size / 2}
        y={y - size / 2}
        width={size}
        height={size}
        role="img"
        aria-label={`${planet.name} icon`}
        preserveAspectRatio="xMidYMid slice"
        onError={() => setIconFailed(true)}
      />
      {badge && (
        <text
          x={x + size / 2 + 1}
          y={y + 2}
          textAnchor="start"
          className={
            planet.chara_karaka
              ? `${karakaBadgeClass(planet.chara_karaka)} text-[6px]`
              : "fill-current text-[6px] font-semibold opacity-80"
          }
        >
          {badge}
        </text>
      )}
    </g>
  );
}
