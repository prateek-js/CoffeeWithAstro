import type { PlanetaryPosition } from "@/lib/moon-transit-engine";
import type { TransitPlanetAnalytics } from "@/lib/transit-lenses";
import { describePlanetMark } from "@/components/chart/transit/geometry";

interface TransitPlanetMarkProps {
  planet: PlanetaryPosition;
  analytics: TransitPlanetAnalytics;
  /** Text size class for the glyph + abbreviation. */
  textClassName?: string;
}

/**
 * One planet inside a North/South chart cell, rendered around the origin of
 * the surrounding `<g transform>`. Carries the Ashtakavarga score (superscript
 * number), a Vedha cross, the Maha/Antar Dasha tag and glow. Every status is
 * text, not colour alone, and mirrored in the `<title>` for screen readers.
 */
export function TransitPlanetMark({
  planet,
  analytics,
  textClassName = "text-[8.5px]",
}: TransitPlanetMarkProps) {
  const isMoon = planet.name === "Moon";
  const abbreviation = planet.name.slice(0, 2);

  return (
    <g data-testid={`chart-mark-${analytics.key}`}>
      <title>{describePlanetMark(analytics)}</title>
      {analytics.dashaRole && (
        <ellipse
          cx={0}
          cy={-3}
          rx={21}
          ry={8}
          data-testid={`dasha-glow-${analytics.key}`}
          className="fill-primary/20 stroke-primary/60 stroke-1"
        />
      )}
      {isMoon && (
        <circle cx={0} cy={-3} r={9} className="fill-accent/30 animate-pulse stroke-accent stroke-1" />
      )}
      <text
        x={0}
        y={0}
        textAnchor="middle"
        className={`${textClassName} font-mono font-semibold ${
          isMoon ? "fill-amber-300" : "fill-foreground/90"
        }`}
      >
        {planet.symbol} {abbreviation}
        {analytics.isRetrograde ? "ᴿ" : ""}
        {analytics.bavScore !== null && (
          <tspan className="text-[7px] fill-accent font-bold">
            {" "}
            {analytics.bavScore}
          </tspan>
        )}
        {analytics.vedha.isBlocked && (
          <tspan className="text-[7px] fill-danger font-bold">
            {" "}
            ✕V
          </tspan>
        )}
        {analytics.dashaRole && (
          <tspan className="text-[6px] fill-primary font-bold">
            {" "}
            {analytics.dashaRole === "maha" ? "MD" : "AD"}
          </tspan>
        )}
      </text>
    </g>
  );
}
