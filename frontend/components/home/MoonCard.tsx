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

/**
 * Formats a sky instant as a short absolute date in the visitor's locale.
 * Exported for the LiveSky scrubbed "as of" stamp: while the section is
 * pinned to a scrubbed instant the clock alone is ambiguous — the scrub
 * stops preserve time-of-day, so a +1 month or +1 year scrub would leave
 * the clock text identical to the live stamp with no date on screen.
 */
export function formatSkyDate(date: Date): string {
  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/**
 * Relative-day qualifier for the Moon ingress line, computed from the
 * instant the card describes (the section's displayed sky instant — the
 * wall clock while live, the scrub pin otherwise — never the wall clock
 * behind a scrub, so the wording stays consistent with the pinned stamp).
 * The Moon changes sign at most ~2.5 days out, so three shapes cover every
 * case: "tonight at 03:00", "tomorrow at 03:00", "on 12 Feb at 03:00".
 */
function ingressDayQualifier(from: Date, to: Date): string {
  const startOfDay = (d: Date) =>
    new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOfDay(to) - startOfDay(from)) / 86_400_000);
  if (days <= 0) return "tonight";
  if (days === 1) return "tomorrow";
  return `on ${to.toLocaleDateString(undefined, { day: "numeric", month: "short" })}`;
}

/**
 * `asOf` is the instant the card describes — the section's displayed sky
 * instant — so the ingress line's relative-day wording ("tonight",
 * "tomorrow") matches the instant the visitor is actually looking at.
 */
export function MoonCard(props: { moon: MoonCardView; asOf: Date }): JSX.Element {
  const { moon, asOf } = props;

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
            Moves into {moon.nextSignName} {ingressDayQualifier(asOf, moon.nextSignAt)}{" "}
            at {formatSkyTime(moon.nextSignAt)}
          </span>
        </p>
      </div>
    </div>
  );
}
