"use client";

import { useMemo, type JSX } from "react";

import { GrahaList } from "./GrahaList";
import { LocalCosmicSky } from "./LocalCosmicSky";
import { MoonCard, formatSkyDate, formatSkyTime } from "./MoonCard";
import { SkyOrrery } from "./SkyOrrery";
import { SkyScrubber } from "./SkyScrubber";
import { useLiveSkyDate } from "@/hooks/useLiveSkyDate";
import { buildLiveSky } from "@/lib/live-sky";

export function LiveSky(): JSX.Element {
  const { date, isLive, scrubTo, backToToday } = useLiveSkyDate();

  // One engine pass per date feeds both panes, so the Moon card, the list
  // and the orrery always agree on the same instant. Memoised on the Date
  // identity: the scrubber fires onChange per drag event, and a slider
  // dragging through many instants must not pay one full engine pass per
  // frame for frames whose date never changed.
  const view = useMemo(() => (date === null ? null : buildLiveSky(date)), [date]);

  return (
    <section data-testid="live-sky-section" className="w-full">
      {/* ----------------------------------------------------------------
          The orrery and the scrubber are driven by the SAME date/isLive
          this section renders from, and their handlers call this
          component's scrubTo/backToToday, so the wheel, the Moon card, the
          list and the "as of" stamp can never disagree about the instant.
         ---------------------------------------------------------------- */}
      <div className="flex flex-col gap-4">
        {date !== null && (
          <>
            <SkyOrrery orbs={view !== null ? view.orbs : []} />
            <SkyScrubber
              value={date}
              isLive={isLive}
              onChange={scrubTo}
              onBackToToday={backToToday}
            />
          </>
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-8">
        {/* Moon card pane */}
        <div className="rounded-2xl border border-border/70 bg-surface/75 p-5 shadow-sm backdrop-blur-xl sm:p-6 lg:col-span-6">
          {view === null ? (
            <MoonCardSkeleton />
          ) : (
            <MoonCard moon={view.moon} asOf={view.asOf} />
          )}
        </div>

        {/* Graha list pane */}
        <div className="rounded-2xl border border-border/70 bg-surface/75 p-5 shadow-sm backdrop-blur-xl sm:p-6 lg:col-span-6">
          <div className="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-3">
            <h3 className="font-serif text-xl font-semibold tracking-tight text-foreground">
              The Grahas
            </h3>
            {view !== null && (
              <p
                data-testid="live-sky-as-of"
                className="min-w-0 max-w-full break-words font-mono text-xs tabular-nums text-foreground/80 sm:shrink-0"
              >
                {isLive ? (
                  <>As of {formatSkyTime(view.asOf)}</>
                ) : (
                  /* Scrubbed: the clock alone is not enough — the scrub stops
                     preserve time-of-day, so a +1 month/+1 year pin would
                     leave the clock text identical to the live stamp. An
                     absolute date is the only unambiguous marker. */
                  <>
                    As of {formatSkyDate(view.asOf)} at {formatSkyTime(view.asOf)} ·
                    scrubbed
                  </>
                )}
              </p>
            )}
          </div>

          <div className="mt-4">
            {view === null ? <GrahaListSkeleton /> : <GrahaList grahas={view.grahas} />}
          </div>
        </div>
      </div>

      <div className="mt-10">
        <LocalCosmicSky date={date} isLive={isLive} />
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
