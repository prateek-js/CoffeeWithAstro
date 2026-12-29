"use client";

import type { JSX } from "react";
import type { SkyOverheadResponse, SkyPlace } from "@/lib/local-sky-contract";
import {
  formatCompassBearing,
  formatHorizonState,
  formatObserverCoordinates,
  formatSkyLocalTime,
  getPlacePrecisionNote,
} from "@/lib/local-sky-present";
import { SkyErrorDetails } from "./SkyErrorDetails";

const PLANET_GLYPHS: Record<string, string> = {
  Sun: "☉",
  Moon: "☽",
  Mercury: "☿",
  Venus: "♀",
  Mars: "♂",
  Jupiter: "♃",
  Saturn: "♄",
};

export function SkyOverheadCard(props: {
  place: SkyPlace;
  payload: SkyOverheadResponse | null;
  isUpdating: boolean;
  requestedAsOf: string | null;
  error: string | null;
  onRetry?: () => void;
}): JSX.Element {
  const { place, payload, isUpdating, requestedAsOf, error, onRetry } = props;
  const precisionNote = getPlacePrecisionNote(place);
  const localTime = payload ? formatSkyLocalTime(payload) : null;
  const showRequestedTarget = isUpdating && requestedAsOf !== null && requestedAsOf !== payload?.asOf;
  const aboveCount = payload ? payload.bodies.filter((b) => b.aboveHorizon).length : 0;

  return (
    <section className="space-y-4 rounded-2xl border border-border/75 bg-background/70 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h4 className="font-serif text-lg font-semibold text-foreground">
            Sky at {place.label}
          </h4>
          <p className="mt-0.5 text-xs text-foreground/65">
            Observer: {formatObserverCoordinates(place.lat, place.lng)}
          </p>
          {precisionNote && (
            <p className="mt-1 text-xs text-amber-400">{precisionNote}</p>
          )}
        </div>

        {localTime && (
          <div className="text-left text-xs sm:text-right">
            <p className="font-semibold text-foreground">{localTime.text}</p>
            <p className="text-foreground/60">{localTime.timeZone}</p>
            {localTime.warning && (
              <p className="text-amber-400">{localTime.warning}</p>
            )}
          </div>
        )}
      </div>

      {showRequestedTarget && requestedAsOf && (
        <p className="text-xs text-foreground/70">
          Target shared instant (UTC):{" "}
          <time dateTime={requestedAsOf} className="font-mono text-foreground">
            {requestedAsOf}
          </time>
        </p>
      )}

      {isUpdating && (
        <p role="status" className="text-xs text-foreground/75">
          {payload
            ? "Updating sky for the new instant. Showing previous values below."
            : "Finding the sky for this place..."}
        </p>
      )}

      {error && (
        <div
          role="alert"
          className="space-y-2 rounded-xl border border-danger/40 bg-danger/10 p-3 text-sm text-foreground"
        >
          <p>{error}</p>
          <div className="flex flex-wrap items-center gap-3">
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="min-h-11 rounded-lg border border-border px-3 text-xs font-semibold hover:bg-surface-muted"
              >
                Try again
              </button>
            )}
            <SkyErrorDetails
              family="sky-request-failed"
              route="/api/sky/overhead"
            />
          </div>
        </div>
      )}

      {payload && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/60 bg-surface/75 px-3.5 py-2.5 text-xs">
            <span className="font-semibold text-foreground">
              {aboveCount} of {payload.bodies.length} planets currently above your horizon
            </span>
            <span className="text-foreground/60">
              Positive angles are up in the sky · Negative are below Earth
            </span>
          </div>

          <ul className="divide-y divide-border/60 rounded-xl border border-border/60 bg-surface/65">
            {payload.bodies.map((body) => {
              const altitudePct = Math.min(
                100,
                Math.max(6, Math.round((Math.abs(body.trueAltitudeDeg) / 90) * 100)),
              );
              return (
                <li
                  key={body.body}
                  data-testid="overhead-body-row"
                  data-body={body.body}
                  className="flex flex-col gap-1.5 px-3.5 py-2.5 text-sm sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      aria-hidden="true"
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-sm ${
                        body.aboveHorizon
                          ? "bg-primary/15 text-primary ring-1 ring-primary/30"
                          : "bg-surface-muted text-foreground/45"
                      }`}
                    >
                      {PLANET_GLYPHS[body.body] ?? "•"}
                    </span>
                    <span className="font-semibold text-foreground">{body.body}</span>
                    <span
                      className={`text-[11px] font-medium ${
                        body.aboveHorizon ? "text-primary" : "text-foreground/45"
                      }`}
                    >
                      {body.aboveHorizon ? "Up in sky" : "Below horizon"}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs sm:justify-end">
                    <div
                      aria-hidden="true"
                      className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-surface-muted md:block"
                    >
                      <div
                        className={`h-full rounded-full ${
                          body.aboveHorizon ? "bg-primary" : "bg-foreground/25"
                        }`}
                        style={{ width: `${altitudePct}%` }}
                      />
                    </div>
                    <span
                      className={
                        body.aboveHorizon
                          ? "font-semibold tabular-nums text-foreground"
                          : "tabular-nums text-foreground/55"
                      }
                    >
                      {formatHorizonState(body)}
                    </span>
                    <span className="min-w-[6.5rem] text-right tabular-nums text-foreground/65">
                      {formatCompassBearing(body.azimuthDeg)}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}

      <div className="space-y-1 border-t border-border/50 pt-3 text-[11px] leading-relaxed text-foreground/55">
        <p>
          Geometric altitude with no weather/refraction adjustment; above the horizon does not
          guarantee visibility.
        </p>
        <p>
          Rahu and Ketu are orbital nodes, not physical objects, so they are omitted from the local
          horizon list.
        </p>
      </div>
    </section>
  );
}
