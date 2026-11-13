"use client";

import { Card } from "@/components/ui/Card";
import { CosmicBrewLoader } from "@/components/ui/CosmicBrewLoader";
import { useMoonCycle } from "@/hooks/useMoonCycle";
import { MoonGraphic } from "@/components/dashboard/MoonGraphic";

const WAXING_PHASES = new Set([
  "New Moon",
  "Waxing Crescent",
  "First Quarter",
  "Waxing Gibbous",
]);

function isWaxingPhase(phaseName: string): boolean {
  return WAXING_PHASES.has(phaseName);
}

/**
 * Calculates whole days remaining until an ISO timestamp. Returns 0 for
 * timestamps already in the past (so "today" reads instead of a negative
 * count) — upstream timestamps here are always upcoming lunar phases.
 */
export function daysUntil(isoTimestamp: string, now: Date = new Date()): number {
  const target = new Date(isoTimestamp);
  if (Number.isNaN(target.getTime())) return 0;

  const diffMs = target.getTime() - now.getTime();
  return Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
}

function countdownText(days: number): string {
  if (days === 0) return "Today";
  if (days === 1) return "In 1 day";
  return `In ${days} days`;
}

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

export function MoonCycleCard() {
  const { moonCycle, loading, error } = useMoonCycle();

  if (loading) {
    return (
      <Card data-testid="moon-cycle-card-loading" className="border-accent/40 bg-surface">
        <CosmicBrewLoader
          variant="bar"
          title="Reading the Moon cycle…"
          subtitle="Aligning lunar illumination, paksha & upcoming nakshatras"
        />
      </Card>
    );
  }

  if (error || !moonCycle) {
    return (
      <Card data-testid="moon-cycle-card-error" className="border-accent/40 bg-surface">
        <p className="text-sm text-foreground/60">{error ?? "Failed to load the Moon cycle."}</p>
      </Card>
    );
  }

  const { current_phase: current, upcoming_phases: upcoming } = moonCycle;

  return (
    <Card data-testid="moon-cycle-card" className="border-accent/40 bg-surface">
      <div className="flex flex-col gap-5">
        <div>
          <p className="text-xs uppercase tracking-wide text-foreground/60">Moon Cycle</p>
          <h2 className="mt-1 text-xl font-serif font-semibold">{current.phase_name}</h2>
        </div>

        <div className="flex items-center gap-4">
          <MoonGraphic
            size="lg"
            illuminationPercent={current.illumination_percent}
            waxing={isWaxingPhase(current.phase_name)}
          />
          <div className="flex flex-col gap-1">
            <span
              data-testid="moon-illumination-badge"
              className="inline-flex w-fit items-center gap-1.5 rounded-full border border-accent/40 bg-surface-muted px-2.5 py-1 text-xs font-medium text-accent"
            >
              ● {current.illumination_percent.toFixed(0)}% Illuminated
            </span>
            <p className="text-xs text-foreground/60">
              {current.age_days.toFixed(1)} days old · {current.paksha} Paksha
            </p>
            <p className="text-xs text-foreground/60">
              {current.sign} · {current.nakshatra} Nakshatra (Pada {current.nakshatra_pada})
            </p>
          </div>
        </div>

        <div>
          <p className="mb-2 text-xs uppercase tracking-wide text-foreground/60">
            Upcoming Phases
          </p>
          <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-4">
            {upcoming.map((phase) => {
              const days = daysUntil(phase.exact_timestamp);
              return (
                <div
                  key={phase.phase_name}
                  data-testid="moon-upcoming-phase"
                  className="flex flex-col gap-2 rounded-lg border border-border bg-surface-muted p-3"
                >
                  <MoonGraphic
                    size="sm"
                    illuminationPercent={
                      phase.phase_name === "New Moon"
                        ? 0
                        : phase.phase_name === "Full Moon"
                          ? 100
                          : 50
                    }
                    waxing={isWaxingPhase(phase.phase_name)}
                  />
                  <p className="font-serif text-sm font-semibold text-foreground">
                    {phase.phase_name}
                  </p>
                  <p className="text-xs text-foreground/60">
                    {formatDate(phase.exact_timestamp)} · {phase.sign}
                  </p>
                  <p
                    data-testid="moon-countdown"
                    className="text-xs font-medium text-primary"
                  >
                    {countdownText(days)}
                  </p>
                  <p className="text-xs text-foreground/40">{phase.ritual_note}</p>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </Card>
  );
}
