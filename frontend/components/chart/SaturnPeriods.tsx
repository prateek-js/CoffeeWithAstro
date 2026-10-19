"use client";

import { Badge, type BadgeVariant } from "@/components/ui/Badge";
import {
  dhaiyaTitle,
  formatSpan,
  periodState,
  summarizeSaturn,
  todayIso,
  type PeriodState,
} from "@/lib/saturn-periods";
import type { SaturnPeriods as SaturnPeriodsData, SaturnPhase } from "@/types/chart";

export interface SaturnPeriodsProps {
  periods: SaturnPeriodsData | null | undefined;
  /** Injectable for tests; defaults to the viewer's local date. */
  today?: string;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function formatDate(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return `${MONTHS[m - 1]} ${d}, ${y}`;
}

function daysBetween(a: string, b: string): number {
  const toDay = (iso: string) => {
    const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
    return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
  };
  return toDay(b) - toDay(a);
}

const SEVERITY_VARIANT: Record<number, BadgeVariant> = { 3: "danger", 2: "warning", 1: "accent" };

const STATE_LABEL: Record<PeriodState, string> = {
  past: "Past",
  current: "Active",
  upcoming: "Upcoming",
};

function StateBadge({ state }: { state: PeriodState }) {
  const variant: BadgeVariant =
    state === "current" ? "primary" : state === "upcoming" ? "neutral" : "neutral";
  return (
    <Badge variant={variant} className={state === "past" ? "opacity-60" : ""}>
      {STATE_LABEL[state]}
    </Badge>
  );
}

function PhaseRow({ phase, today }: { phase: SaturnPhase; today: string }) {
  const state = periodState(phase.start_date, phase.end_date, today);
  return (
    <li
      className={`flex flex-col gap-1 rounded-lg border px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between ${
        state === "current"
          ? "border-primary/60 bg-primary/5"
          : "border-border/60 bg-surface/40"
      } ${state === "past" ? "opacity-70" : ""}`}
      data-testid={`saturn-phase-${phase.phase_key}-${phase.start_date}`}
    >
      <div className="flex flex-col">
        <span className="text-sm font-medium text-foreground">{phase.phase}</span>
        <span className="text-xs text-foreground/60">
          Saturn in {phase.saturn_sign} · {formatDate(phase.start_date)} –{" "}
          {formatDate(phase.end_date)}
        </span>
      </div>
      <div className="flex items-center gap-2">
        <span className="font-mono text-xs text-foreground/60">
          {formatSpan(daysBetween(phase.start_date, phase.end_date))}
        </span>
        <StateBadge state={state} />
      </div>
    </li>
  );
}

export function SaturnPeriods({ periods, today = todayIso() }: SaturnPeriodsProps) {
  if (!periods) {
    return (
      <div
        className="rounded-xl border border-dashed border-border/80 p-8 text-center text-sm text-foreground/60"
        data-testid="saturn-unavailable"
      >
        Sade Sati and Dhaiya need a fresh chart calculation. Reload the chart to see them.
      </div>
    );
  }

  const summary = summarizeSaturn(periods, today);
  const { status, phase, cycle } = summary;

  const heroTitle =
    status === "sade_sati"
      ? "You are in Sade Sati"
      : status === "dhaiya"
        ? phase
          ? dhaiyaTitle(phase)
          : "Shani Dhaiya"
        : "Saturn is not afflicting your Moon";
  const heroBadge: { label: string; variant: BadgeVariant } =
    status === "neutral"
      ? { label: "Clear", variant: "success" }
      : {
          label: status === "sade_sati" ? "Sade Sati" : "Dhaiya",
          variant: SEVERITY_VARIANT[phase?.severity ?? 1] ?? "accent",
        };

  return (
    <div className="flex flex-col gap-6" data-testid="saturn-periods">
      <section
        className="flex flex-col gap-4 rounded-xl border border-border/70 bg-surface/50 p-5"
        data-testid="saturn-hero"
        data-status={status}
      >
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={heroBadge.variant}>{heroBadge.label}</Badge>
          <span className="text-xs text-foreground/60">
            Measured from your natal Moon in {periods.moon_sign}
          </span>
        </div>

        <h3 className="font-serif text-xl font-medium text-foreground">{heroTitle}</h3>

        {phase && status !== "neutral" ? (
          <>
            <p className="text-sm text-foreground/80" data-testid="saturn-phase-label">
              {phase.phase}
            </p>
            <p className="text-sm text-foreground/70">{phase.narrative}</p>
            <p className="text-xs text-foreground/60">
              Saturn in {phase.saturn_sign}: {formatDate(phase.start_date)} –{" "}
              {formatDate(phase.end_date)}
              {summary.daysRemaining !== null && (
                <> · this stretch ends in {formatSpan(summary.daysRemaining)}</>
              )}
            </p>

            {status === "sade_sati" && cycle && summary.cycleProgress !== null && (
              <div className="flex flex-col gap-1.5" data-testid="saturn-cycle-progress">
                <div className="flex justify-between text-xs text-foreground/60">
                  <span>
                    Cycle {cycle.cycle_number}: {formatDate(cycle.start_date)}
                  </span>
                  <span>{formatDate(cycle.end_date)}</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-surface-muted">
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{ width: `${summary.cycleProgress}%` }}
                  />
                </div>
                <span className="text-xs text-foreground/60">
                  {summary.cycleProgress}% through this Sade Sati
                </span>
              </div>
            )}

            {phase.remedy && (
              <div
                className="rounded-lg border border-border/60 bg-surface-muted/60 p-3 text-sm"
                data-testid="saturn-remedy"
              >
                <p className="mb-1 font-medium text-foreground">Artisanal coffee remedy</p>
                <ul className="flex flex-col gap-0.5 text-foreground/70">
                  <li>Brew: {phase.remedy.brew_method}</li>
                  <li>Beans: {phase.remedy.bean_origin}</li>
                  <li>Note: {phase.remedy.mineral_note}</li>
                </ul>
              </div>
            )}
          </>
        ) : (
          <p className="text-sm text-foreground/70">
            Saturn is not in the 12th, 1st, 2nd, 4th or 8th sign from your Moon right now, so
            neither Sade Sati nor Dhaiya is running.
          </p>
        )}

        {summary.next && (
          <p className="text-xs text-foreground/60" data-testid="saturn-next">
            Next: {summary.next.label} begins {formatDate(summary.next.start)}
          </p>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h3 className="font-serif text-base font-medium text-foreground">
          Sade Sati cycles (7½ years each)
        </h3>
        {periods.sade_sati.length === 0 ? (
          <p className="text-sm text-foreground/60">No Sade Sati within the first 100 years.</p>
        ) : (
          periods.sade_sati.map((c) => {
            const state = periodState(c.start_date, c.end_date, today);
            return (
              <div
                key={c.cycle_number}
                className="flex flex-col gap-2 rounded-xl border border-border/70 bg-surface/40 p-4"
                data-testid={`saturn-cycle-${c.cycle_number}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-medium text-foreground">
                    Cycle {c.cycle_number} · {formatDate(c.start_date)} – {formatDate(c.end_date)}
                  </span>
                  <StateBadge state={state} />
                </div>
                <ul className="flex flex-col gap-2">
                  {c.phases.map((p) => (
                    <PhaseRow key={`${p.phase_key}-${p.start_date}`} phase={p} today={today} />
                  ))}
                </ul>
              </div>
            );
          })
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h3 className="font-serif text-base font-medium text-foreground">
          Shani Dhaiya windows (2½ years each)
        </h3>
        {periods.dhaiya.length === 0 ? (
          <p className="text-sm text-foreground/60">No Dhaiya within the first 100 years.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {periods.dhaiya.map((d) => {
              const state = periodState(d.start_date, d.end_date, today);
              return (
                <li
                  key={`${d.phase_key}-${d.start_date}`}
                  className={`flex flex-col gap-1 rounded-lg border px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between ${
                    state === "current"
                      ? "border-primary/60 bg-primary/5"
                      : "border-border/60 bg-surface/40"
                  } ${state === "past" ? "opacity-70" : ""}`}
                  data-testid={`saturn-dhaiya-${d.start_date}`}
                >
                  <div className="flex flex-col">
                    <span className="text-sm font-medium text-foreground">{dhaiyaTitle(d)}</span>
                    <span className="text-xs text-foreground/60">
                      Saturn in {d.saturn_sign} · {formatDate(d.start_date)} –{" "}
                      {formatDate(d.end_date)}
                    </span>
                    {d.segments.length > 1 && (
                      <span className="text-xs text-foreground/50">
                        Saturn briefly leaves and re-enters while retrograde (
                        {d.segments
                          .map(([s, e]) => `${formatDate(s)} – ${formatDate(e)}`)
                          .join("; ")}
                        ).
                      </span>
                    )}
                  </div>
                  <StateBadge state={state} />
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <p className="text-xs text-foreground/50">
        Computed with the Lahiri sidereal zodiac from Saturn&apos;s position at 00:00 UT each day.
        Where Saturn turns retrograde across a sign boundary, the phase repeats and is listed as
        its own row.
      </p>
    </div>
  );
}
