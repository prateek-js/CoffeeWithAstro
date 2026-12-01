"use client";

import type { JSX } from "react";

import { MoonGraphic } from "@/components/dashboard/MoonGraphic";
import type { MoonCardView } from "@/lib/live-sky";

/**
 * Formats a sky instant as a bare clock time in the visitor's timezone.
 * Exported for the LiveSky "as of" stamp and the Moon ingress line so the
 * whole section shows one consistent time format.
 */
export function formatSkyTime(date: Date): string {
  return date.toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function MoonCard(props: { moon: MoonCardView }): JSX.Element {
  const { moon } = props;

  return (
    <div
      data-testid="live-sky-moon-card"
      className="flex flex-col gap-5 sm:flex-row sm:items-center"
    >
      <div className="flex flex-col items-center gap-2">
        <MoonGraphic
          size="lg"
          illuminationPercent={moon.illuminationPct}
          waxing={moon.waxing}
        />
        <span
          data-testid="live-sky-moon-illumination"
          className="inline-flex w-fit items-center rounded-full border border-accent/40 bg-surface-muted px-2.5 py-1 font-mono text-xs font-semibold tabular-nums text-accent"
        >
          {moon.illuminationPct}% illuminated
        </span>
      </div>

      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
          The Moon right now
        </p>
        <h3 className="mt-1 font-serif text-2xl font-semibold tracking-tight text-foreground">
          {moon.phaseName}
        </h3>
        <p className="mt-1 text-sm text-foreground/75">
          {moon.paksha} Paksha · {moon.tithiName} Tithi · {moon.illuminationPct}% lit
        </p>

        <dl className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div className="rounded-xl border border-border/70 bg-surface/60 px-3 py-2">
            <dt className="text-[11px] font-semibold uppercase tracking-wider text-foreground/55">
              Rashi
            </dt>
            <dd className="mt-0.5 text-sm font-medium text-foreground">
              {moon.signName}
            </dd>
          </div>
          <div className="rounded-xl border border-border/70 bg-surface/60 px-3 py-2">
            <dt className="text-[11px] font-semibold uppercase tracking-wider text-foreground/55">
              Nakshatra
            </dt>
            <dd className="mt-0.5 text-sm font-medium text-foreground">
              {moon.nakshatraName} · Pada {moon.pada}
            </dd>
          </div>
        </dl>

        <p className="mt-4 flex items-center gap-2 rounded-xl border border-accent/40 bg-accent/5 px-3.5 py-2.5 text-sm text-foreground">
          <span className="h-2 w-2 shrink-0 rounded-full bg-accent animate-pulse" aria-hidden="true" />
          <span>
            Moves into {moon.nextSignName} at {formatSkyTime(moon.nextSignAt)}
          </span>
        </p>
      </div>
    </div>
  );
}
