import { ZODIAC_SYMBOLS, type PlanetaryPosition } from "@/lib/moon-transit-engine";
import { getConflictText, getTransitInterpretation } from "@/lib/transit-interpretation";
import {
  TRANSIT_PLANET_KEYS,
  planetKey,
  type TransitAnalytics,
  type TransitLens,
} from "@/lib/transit-lenses";
import { houseInLens } from "@/components/chart/transit/geometry";

interface TransitFeedProps {
  viewMode: TransitLens;
  planets: PlanetaryPosition[];
  analytics: TransitAnalytics;
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

/**
 * The per-graha transit feed: position in both lenses, Ashtakavarga score,
 * Vedha status, Dasha-lord emphasis, and the interpretation text for the
 * active lens (with the Lagna-vs-Moon conflict line when the lenses disagree).
 */
export function TransitFeed({ viewMode, planets, analytics }: TransitFeedProps) {
  const { dasha, transits } = analytics;
  const otherLens: TransitLens = viewMode === "lagna" ? "moon" : "lagna";

  return (
    <div
      className="flex flex-col gap-4 p-5 rounded-2xl border border-border/70 bg-surface/60 backdrop-blur-xl"
      data-testid="transit-feed"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <span className="text-[10px] uppercase font-bold tracking-wider text-accent">
            Graha Transit Feed · {viewMode === "lagna" ? "Outer Reality" : "Inner Mindscape"}
          </span>
          <span className="text-xs text-foreground/60">
            Numbers beside each graha are its Ashtakavarga points (0–8) in the sign it occupies.
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold" data-testid="transit-dasha-lords">
          <span className="rounded-full border border-primary/40 bg-primary/10 px-2.5 py-1 text-primary">
            MD · {dasha.maha ? capitalize(dasha.maha) : "—"}
          </span>
          <span className="rounded-full border border-primary/40 bg-primary/10 px-2.5 py-1 text-primary">
            AD · {dasha.antar ? capitalize(dasha.antar) : "—"}
          </span>
        </div>
      </div>

      <ul className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {TRANSIT_PLANET_KEYS.map((key) => {
          const a = transits[key];
          const position = planets.find((p) => planetKey(p.name) === key);
          if (!a || !position) return null;

          const house = houseInLens(a, viewMode);
          const otherHouse = houseInLens(a, otherLens);
          const favorable =
            viewMode === "lagna" ? a.interpretation.lagnaFavorable : a.interpretation.moonFavorable;
          const text = getTransitInterpretation(key, house, viewMode);

          return (
            <li
              key={key}
              data-testid={`transit-feed-${key}`}
              data-dasha-role={a.dashaRole ?? undefined}
              className={`flex flex-col gap-2 rounded-xl border p-3 transition-shadow ${
                a.dashaRole
                  ? "border-primary/60 bg-primary/5 shadow-lg shadow-primary/30"
                  : "border-border/50 bg-surface/40"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex flex-col">
                  <span className="flex flex-wrap items-center gap-1.5 font-serif text-base font-semibold text-foreground">
                    <span className="text-accent">{position.symbol}</span>
                    <span>{a.name}</span>
                    {a.isRetrograde && (
                      <span className="text-[10px] uppercase tracking-wider text-foreground/60">
                        Retrograde
                      </span>
                    )}
                    {a.dashaRole && (
                      <span
                        className="rounded border border-primary/50 bg-primary/15 px-1.5 py-0.5 text-[10px] font-bold text-primary"
                        data-testid={`dasha-tag-${key}`}
                        title={a.dashaRole === "maha" ? "Maha Dasha lord" : "Antar Dasha lord"}
                      >
                        {a.dashaRole === "maha" ? "MD" : "AD"}
                      </span>
                    )}
                  </span>
                  <span className="text-xs text-foreground/60">
                    {ZODIAC_SYMBOLS[a.signIndex]} {position.signName} · {a.degreeInSign.toFixed(2)}°
                  </span>
                </div>

                {a.bavScore !== null && (
                  <span
                    className="shrink-0 rounded-lg border border-accent/40 bg-accent/10 px-2 py-1 text-xs font-bold font-mono text-accent"
                    data-testid={`bav-${key}`}
                    title="Bhinnashtakavarga points in the occupied sign"
                  >
                    BAV {a.bavScore}/8
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                <span className="rounded border border-border/60 bg-surface px-1.5 py-0.5 text-foreground">
                  House {house} from {viewMode === "lagna" ? "Lagna" : "Moon"}
                </span>
                <span className="rounded border border-border/40 px-1.5 py-0.5 text-foreground/60">
                  H{otherHouse} from {viewMode === "lagna" ? "Moon" : "Lagna"}
                </span>
                <span
                  className={`rounded px-1.5 py-0.5 ${
                    favorable
                      ? "border border-emerald-500/40 bg-emerald-500/10 text-emerald-400"
                      : "border border-amber-500/40 bg-amber-500/10 text-amber-400"
                  }`}
                >
                  {favorable ? "✓ Favorable" : "△ Testing"}
                </span>
                {a.vedha.isBlocked && (
                  <span
                    className="rounded border border-danger/50 bg-danger/10 px-1.5 py-0.5 text-danger"
                    data-testid={`vedha-${key}`}
                  >
                    ✕ Vedha: blocked by {a.vedha.blockedBy.map(capitalize).join(", ")} in H
                    {a.vedha.vedhaHouse} from Moon
                  </span>
                )}
              </div>

              <p className="text-xs text-foreground/80 leading-relaxed">{text}</p>

              {a.interpretation.conflict && (
                <p
                  className="rounded-lg border border-primary/30 bg-primary/5 px-2.5 py-1.5 text-[11px] font-semibold text-foreground"
                  data-testid={`conflict-${key}`}
                  data-conflict={a.interpretation.conflict}
                >
                  {getConflictText(a.interpretation.conflict)}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
