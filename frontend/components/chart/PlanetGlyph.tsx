import { useState } from "react";

import { PLANET_ICON_SRC } from "@/lib/planet-icons";
import { getPlanetTooltipSummary, isPlanetRetrograde } from "@/lib/planet-status";
import { CHARA_KARAKA_ABBR, planetAbbreviation, type ChartPlanet } from "@/types/chart";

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
 *
 * `variant="transit"` (TASK-034) renders the marker in the accent color with
 * a dashed ring so transit positions are distinguishable from natal
 * placements when both occupy the same house cell.
 */
export interface PlanetGlyphProps {
  planet: ChartPlanet;
  /** Center of the icon/text, in the parent SVG's coordinate space. */
  x: number;
  y: number;
  /** Icon side length; ignored in text-fallback mode. */
  size: number;
  /** "natal" (default) vs "transit" (accent-tinted, dashed ring) rendering. */
  variant?: "natal" | "transit";
  /** Optional all planets list in the chart to assess combustion distance */
  allPlanets?: ChartPlanet[];
  /** Optional hover event handler for rich interactive tooltip popover */
  onHover?: (planet: ChartPlanet | null, coords: { x: number; y: number } | null) => void;
  /** Reduced public charts exclude degree-bearing SVG titles as well as rich hover cards. */
  showPrecision?: boolean;
}

function karakaBadgeClass(karaka: ChartPlanet["chara_karaka"]): string {
  if (karaka === "Atmakaraka") return "fill-warning font-bold";
  if (karaka === "Amatyakaraka") return "fill-accent font-bold";
  if (karaka) return "fill-primary font-bold";
  return "";
}

function karakaSuffix(karaka: ChartPlanet["chara_karaka"]): string {
  return karaka ? ` ${CHARA_KARAKA_ABBR[karaka]}` : "";
}

export function PlanetGlyph({
  planet,
  x,
  y,
  size,
  variant = "natal",
  allPlanets,
  onHover,
  showPrecision = true,
}: PlanetGlyphProps) {
  const [iconFailed, setIconFailed] = useState(false);
  const iconSrc = PLANET_ICON_SRC[planet.name];
  const isTransit = variant === "transit";
  const isRetro = isPlanetRetrograde(planet);
  const tooltipSummary = showPrecision
    ? getPlanetTooltipSummary(planet, allPlanets)
    : `${planet.name} · ${planet.sign_name} · ${planet.nakshatra_name}, pada ${planet.pada}`;

  if (!iconSrc || iconFailed) {
    return (
      <g
        data-testid={`planet-${planet.name}`}
        className="cursor-pointer"
        onMouseEnter={() => onHover?.(planet, { x, y })}
        onMouseLeave={() => onHover?.(null, null)}
      >
        <title>{tooltipSummary}</title>
        <text
          x={x}
          y={y + 3}
          textAnchor="middle"
          className={`text-[10px] font-semibold ${
            isTransit ? "fill-accent" : "fill-current"
          }`}
        >
          {planetAbbreviation(planet.name)}
          {isRetro ? "(R)" : ""}
          {planet.chara_karaka && (
            <tspan className={karakaBadgeClass(planet.chara_karaka)}>
              {karakaSuffix(planet.chara_karaka)}
            </tspan>
          )}
        </text>
      </g>
    );
  }

  const badge = `${isRetro ? "(R)" : ""}${karakaSuffix(planet.chara_karaka).trim()}`;
  // Dashed halo around the icon in transit mode — a single half-stroke of
  // padding keeps it visible even when a natal glyph sits directly beside it.
  const haloRadius = size / 2 + 2;

  return (
    <g
      data-testid={`planet-${planet.name}`}
      className="cursor-pointer"
      onMouseEnter={() => onHover?.(planet, { x, y })}
      onMouseLeave={() => onHover?.(null, null)}
    >
      <title>{tooltipSummary}</title>
      {isTransit && (
        <circle
          cx={x}
          cy={y}
          r={haloRadius}
          fill="none"
          strokeWidth={0.85}
          strokeDasharray="2.5 1.5"
          className="stroke-accent"
          data-testid={`planet-${planet.name}-transit-ring`}
        />
      )}
      <image
        href={iconSrc}
        x={x - size / 2}
        y={y - size / 2}
        width={size}
        height={size}
        role="img"
        aria-label={`${planet.name} icon`}
        preserveAspectRatio="xMidYMid slice"
        opacity={isTransit ? 0.95 : undefined}
        onError={() => setIconFailed(true)}
      />
      {badge && (
        <text
          x={x + size / 2 + 1}
          y={y + 2.5}
          textAnchor="start"
          className={
            planet.chara_karaka
              ? `${karakaBadgeClass(planet.chara_karaka)} text-[7px] font-bold`
              : isTransit
                ? "fill-accent text-[7px] font-bold"
                : "fill-current text-[7px] font-bold opacity-85"
          }
        >
          {badge}
        </text>
      )}
    </g>
  );
}
