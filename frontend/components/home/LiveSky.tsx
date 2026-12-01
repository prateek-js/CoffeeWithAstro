"use client";

import {
  useImperativeHandle,
  useMemo,
  type JSX,
  type Ref,
} from "react";

import { GrahaList } from "./GrahaList";
import { MoonCard, formatSkyTime } from "./MoonCard";
import { useLiveSkyDate } from "@/hooks/useLiveSkyDate";
import { buildLiveSky } from "@/lib/live-sky";

/**
 * Handle the time scrubber (Task 4, SkyScrubber) drives: the same pin
 * interface as useLiveSkyDate, exposed on the section via a ref. The
 * scrubber mounts inside this section in Task 4 and can also call the
 * hook's scrubTo/backToToday directly; the handle exists so outer
 * markup (or tests) can drive the pin without prop drilling.
 */
export interface LiveSkyHandle {
  scrubTo(date: Date): void;
  backToToday(): void;
}

export function LiveSky(props: { ref?: Ref<LiveSkyHandle> }): JSX.Element {
  const { ref } = props;
  const { date, isLive, scrubTo, backToToday } = useLiveSkyDate();

  useImperativeHandle(
    ref,
    () => ({
      scrubTo,
      backToToday,
    }),
    [scrubTo, backToToday],
  );

  // One engine pass per date feeds both panes, so the Moon card, the list
  // and (from Task 4) the orrery always agree on the same instant. Memoised
  // on the Date identity: Task 4's scrubber fires onChange per drag event,
  // and a slider dragging through many instants must not pay one full
  // engine pass per frame for frames whose date never changed.
  const view = useMemo(() => (date === null ? null : buildLiveSky(date)), [date]);

  return (
    <section data-testid="live-sky-section" className="w-full">
      {/* ----------------------------------------------------------------
          ORRERY SLOT (Task 4): SkyOrrery and SkyScrubber mount here, above
          the two panes. They must be driven by the SAME date value this
          section renders from — pass this component's `date`/`isLive` down
          and call `scrubTo`/`backToToday` from the useLiveSkyDate() call
          above (also reachable from outside via the LiveSkyHandle ref).
          Until Task 4 lands this placeholder keeps the layout honest.
         ---------------------------------------------------------------- */}
      <div data-testid="live-sky-orrery-slot" className="hidden" aria-hidden="true" />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-8">
        {/* Moon card pane */}
        <div className="rounded-2xl border border-border/70 bg-surface/75 p-5 shadow-sm backdrop-blur-xl sm:p-6 lg:col-span-6">
          {view === null ? <MoonCardSkeleton /> : <MoonCard moon={view.moon} />}
        </div>

        {/* Graha list pane */}
        <div className="rounded-2xl border border-border/70 bg-surface/75 p-5 shadow-sm backdrop-blur-xl sm:p-6 lg:col-span-6">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="font-serif text-xl font-semibold tracking-tight text-foreground">
              The Grahas
            </h3>
            {view !== null && (
              <p
                data-testid="live-sky-as-of"
                className="shrink-0 font-mono text-xs tabular-nums text-foreground/60"
              >
                As of {formatSkyTime(view.asOf)}
                {!isLive && " · scrubbed"}
              </p>
            )}
          </div>

          <div className="mt-4">
            {view === null ? <GrahaListSkeleton /> : <GrahaList grahas={view.grahas} />}
          </div>
        </div>
      </div>
    </section>
  );
}

function MoonCardSkeleton() {
  return (
    <div data-testid="live-sky-skeleton" className="animate-pulse" aria-hidden="true">
      <div className="h-3 w-24 rounded bg-surface-muted" />
      <div className="mt-3 h-7 w-48 rounded bg-surface-muted" />
      <div className="mt-6 flex flex-col items-center gap-4 sm:flex-row">
        <div className="h-36 w-36 shrink-0 rounded-full bg-surface-muted" />
        <div className="flex-1 space-y-3 self-stretch">
          <div className="h-10 rounded-xl bg-surface-muted" />
          <div className="h-10 rounded-xl bg-surface-muted" />
          <div className="h-10 rounded-xl bg-surface-muted" />
        </div>
      </div>
    </div>
  );
}

function GrahaListSkeleton() {
  return (
    <div className="animate-pulse" aria-hidden="true">
      <div className="space-y-2">
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
          <div key={i} className="h-11 rounded-xl bg-surface-muted" />
        ))}
      </div>
    </div>
  );
}
