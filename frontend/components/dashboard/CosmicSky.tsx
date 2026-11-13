"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { useFeature } from "@/components/feature-flags/FeatureFlagsProvider";
import { CosmicBrewLoader } from "@/components/ui/CosmicBrewLoader";
import { GlassCard } from "@/components/ui/GlassCard";
import { useTransitSnapshot } from "@/hooks/useTransitSnapshot";
import {
  buildCosmicAlerts,
  buildRadarCards,
  type AlertTone,
} from "@/lib/cosmic-alerts";
import { calculateTransitingPlanets } from "@/lib/moon-transit-engine";
import { applySnapshotToPositions, snapshotTimestamp } from "@/lib/transit-snapshot";

export interface CosmicSkySectionProps {
  /** The active (or most recent) kundli, or null when the user has none. */
  kundliId: string | null;
  kundliName?: string | null;
}

const TONE_DOT: Record<AlertTone, string> = {
  good: "bg-success",
  caution: "bg-danger",
  info: "bg-accent",
};

const PLACEHOLDER_CARDS = [
  { name: "Sun", glyph: "☉", label: "Solar Pulse", tone: "primary" },
  { name: "Moon", glyph: "☽", label: "Lunar Flow", tone: "accent" },
  { name: "Jupiter", glyph: "♃", label: "Expansion", tone: "primary" },
  { name: "Saturn", glyph: "♄", label: "Discipline", tone: "accent" },
] as const;

/**
 * Dashboard "Planetary Radar & Cosmic Weather" card: real current positions
 * of the Sun, Moon, Jupiter and Saturn with degree, nakshatra, dignity and
 * retrograde, plus short personalised alerts for the active kundli. Positions
 * come from the client engine immediately and snap to the backend's Swiss
 * Ephemeris snapshot once it arrives; the alerts need that snapshot (house
 * placement relative to the chart).
 */
export function CosmicSky({ kundliId, kundliName }: CosmicSkySectionProps) {
  // Set after mount so server and client markup match.
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => setNow(new Date()), []);

  const { access } = useFeature("transit_chart");
  const { snapshot, status } = useTransitSnapshot({
    kundliId: kundliId ?? "",
    timestamp: now ? snapshotTimestamp(now) : 0,
    enabled: Boolean(kundliId && now),
    debounceMs: 0,
  });

  const radar = useMemo(() => {
    if (!now) return null;
    const { planets } = calculateTransitingPlanets(now, 0);
    return buildRadarCards(snapshot ? applySnapshotToPositions(planets, snapshot, 0) : planets);
  }, [now, snapshot]);

  const alerts = useMemo(
    () => (snapshot && now ? buildCosmicAlerts(snapshot, now) : []),
    [snapshot, now],
  );

  const showAlerts = Boolean(kundliId) && access === "available";
  const pill = snapshot ? "Live" : status === "loading" ? "Updating…" : "Approximate";

  return (
    <GlassCard className="p-6" data-testid="cosmic-sky">
      <div className="flex items-center justify-between border-b border-border/50 pb-4 mb-4">
        <div>
          <h3 className="font-serif text-lg font-semibold text-foreground">
            Today&rsquo;s Planetary Radar &amp; Cosmic Weather
          </h3>
          <p className="text-xs text-foreground/70">
            Live celestial snapshot calculated using Swiss Ephemeris data
          </p>
        </div>
        <span
          data-testid="ephemeris-status"
          className="rounded-md border border-border bg-surface-muted/80 px-2.5 py-1 text-xs font-mono text-foreground/80"
        >
          Ephemeris: {pill}
        </span>
      </div>

      {showAlerts && (
        <div
          data-testid="cosmic-alerts"
          className="mb-5 rounded-xl border border-primary/30 bg-primary/5 p-4"
        >
          <div className="flex items-center justify-between gap-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-foreground/70">
              Your cosmic alerts{kundliName ? ` · ${kundliName}` : ""}
            </h4>
            <Link
              href="/dashboard/chart"
              className="text-xs font-semibold text-accent hover:underline"
            >
              Open Transit tab →
            </Link>
          </div>

          {status === "error" ? (
            <p className="mt-3 text-xs text-foreground/70">
              Personalised alerts are unavailable right now.
            </p>
          ) : alerts.length === 0 ? (
            <div className="mt-3">
              <CosmicBrewLoader
                variant="bar"
                title="Reading the sky for your chart…"
                subtitle="Checking live Moon house & ingress triggers"
              />
            </div>
          ) : (
            <ul className="mt-3 flex flex-col gap-2">
              {alerts.map((alert) => (
                <li
                  key={alert.id}
                  data-testid={`cosmic-alert-${alert.id}`}
                  className="flex items-start gap-2.5 text-xs leading-relaxed text-foreground/90"
                >
                  <span
                    aria-hidden="true"
                    className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${TONE_DOT[alert.tone]}`}
                  />
                  <span>{alert.text}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {(radar ?? PLACEHOLDER_CARDS).map((card) => (
          <div
            key={card.name}
            data-testid={`radar-${card.name.toLowerCase()}`}
            className="rounded-xl border border-border bg-surface/60 p-3.5"
          >
            <div className="flex items-center justify-between">
              <span className="text-xl">{card.glyph}</span>
              <span
                className={`text-[10px] font-mono font-bold uppercase ${
                  card.tone === "primary" ? "text-primary" : "text-accent"
                }`}
              >
                {card.label}
              </span>
            </div>
            <p className="text-xs font-semibold text-foreground mt-2">
              {"title" in card ? card.title : `${card.name} …`}
            </p>
            <p className="text-[11px] text-foreground/70 mt-1 leading-relaxed">
              {"detail" in card ? card.detail : " "}
            </p>
          </div>
        ))}
      </div>
    </GlassCard>
  );
}
