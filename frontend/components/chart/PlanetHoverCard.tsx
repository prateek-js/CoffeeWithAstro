import { PLANET_ICON_SRC } from "@/lib/planet-icons";
import {
  formatPlanetDegree,
  getPlanetStatusInfo,
} from "@/lib/planet-status";
import { planetAbbreviation, type ChartPlanet } from "@/types/chart";

export interface PlanetHoverCardProps {
  planet: ChartPlanet;
  /** SVG x coordinate */
  x: number;
  /** SVG y coordinate */
  y: number;
  /** SVG viewBox width (300 or 400) */
  viewBoxWidth: number;
  /** SVG viewBox height (300 or 400) */
  viewBoxHeight: number;
  /** All planets in chart for combustion distance checking */
  allPlanets?: ChartPlanet[];
  /** "natal" vs "transit" variant */
  variant?: "natal" | "transit";
}

export function PlanetHoverCard({
  planet,
  x,
  y,
  viewBoxWidth,
  viewBoxHeight,
  allPlanets,
  variant = "natal",
}: PlanetHoverCardProps) {
  const iconSrc = PLANET_ICON_SRC[planet.name];
  const isTransit = variant === "transit";

  const { isRetrograde, isExalted, isDebilitated } = getPlanetStatusInfo(planet, allPlanets);
  const hasDegree = planet.precision?.degree ?? true;
  const hasHouse = planet.precision?.house ?? true;
  const hasNakshatra = planet.precision?.nakshatra ?? true;
  const isCombust = hasDegree && getPlanetStatusInfo(planet, allPlanets).isCombust;
  const hasAnyState = isRetrograde || isCombust || isExalted || isDebilitated;

  const leftPct = (x / viewBoxWidth) * 100;
  const topPct = (y / viewBoxHeight) * 100;
  const clampedLeft = Math.max(16, Math.min(84, leftPct));
  const isTopHalf = topPct <= 45;

  return (
    <div
      className="pointer-events-none absolute z-30 transition-all duration-150 ease-out"
      style={{
        left: `${clampedLeft}%`,
        top: `${topPct}%`,
        transform: isTopHalf ? "translate(-50%, 20%)" : "translate(-50%, -120%)",
      }}
      data-testid="planet-hover-card"
      data-testid-planet={planet.name}
    >
      <div className="flex min-w-[150px] max-w-[220px] flex-col gap-2 rounded-xl border border-border/80 bg-surface/95 p-3 text-foreground shadow-2xl backdrop-blur-md">
        {/* Header: Planet Icon + Name + Degree */}
        <div className="flex items-center justify-between gap-2 border-b border-border/50 pb-1.5">
          <div className="flex items-center gap-1.5">
            {iconSrc ? (
              <img
                src={iconSrc}
                alt=""
                className="h-4 w-4 object-contain"
                aria-hidden="true"
              />
            ) : (
              <span className="flex h-4 w-4 items-center justify-center rounded bg-primary/10 text-[9px] font-bold text-primary">
                {planetAbbreviation(planet.name)}
              </span>
            )}
            <span className="font-serif text-sm font-bold tracking-tight text-primary">
              {planet.name}
            </span>
            {isTransit && (
              <span className="rounded bg-accent/15 px-1 py-0.2 text-[8.5px] font-semibold text-accent">
                Transit
              </span>
            )}
          </div>
          {hasDegree ? (
            <span className="font-mono text-xs font-bold text-foreground">
              {planet.precision?.approximateDegree ? "~" : ""}{formatPlanetDegree(planet.degree_in_sign)}
            </span>
          ) : null}
        </div>

        {/* Sign & Nakshatra Placement */}
        <div className="flex flex-col gap-0.5 text-[11px] text-foreground/75">
          <div className="flex items-center justify-between font-medium">
            <span>Sign</span>
            <span className="text-foreground">{planet.sign_name}</span>
          </div>
          {hasNakshatra && planet.nakshatra_name && (
            <div className="flex items-center justify-between text-[10px] text-foreground/60">
              <span>Nakshatra</span>
              <span>
                {planet.nakshatra_name} (Pada {planet.pada})
              </span>
            </div>
          )}
          {hasHouse && planet.house_number && (
            <div className="flex items-center justify-between text-[10px] text-foreground/60">
              <span>House</span>
              <span>House {planet.house_number}</span>
            </div>
          )}
        </div>

        {/* Status Badges: Retrograde, Combust, Exalted, Debilitated */}
        {hasAnyState && (
          <div className="flex flex-wrap gap-1 border-t border-border/40 pt-1.5">
            {isRetrograde && (
              <span
                data-testid="status-retrograde"
                className="inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/15 px-1.5 py-0.5 text-[9.5px] font-bold text-amber-500 dark:text-amber-400"
              >
                <span>Ⓡ</span> Retrograde
              </span>
            )}
            {isCombust && (
              <span
                data-testid="status-combust"
                className="inline-flex items-center gap-1 rounded-md border border-red-500/30 bg-red-500/15 px-1.5 py-0.5 text-[9.5px] font-bold text-red-500 dark:text-red-400"
              >
                <span>🔥</span> Combust
              </span>
            )}
            {isExalted && (
              <span
                data-testid="status-exalted"
                className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/15 px-1.5 py-0.5 text-[9.5px] font-bold text-emerald-500 dark:text-emerald-400"
              >
                <span>⭐</span> Exalted
              </span>
            )}
            {isDebilitated && (
              <span
                data-testid="status-debilitated"
                className="inline-flex items-center gap-1 rounded-md border border-rose-500/30 bg-rose-500/15 px-1.5 py-0.5 text-[9.5px] font-bold text-rose-500 dark:text-rose-400"
              >
                <span>⚠️</span> Debilitated
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
