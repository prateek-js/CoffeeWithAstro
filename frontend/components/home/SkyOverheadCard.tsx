"use client";

import type { SkyOverheadResponse, SkyPlace } from "@/lib/local-sky-contract";
import {
  formatCompassBearing,
  formatHorizonState,
  formatObserverCoordinates,
  formatSkyLocalTime,
  getPlacePrecisionNote,
} from "@/lib/local-sky-present";
import { Button } from "@/components/ui/Button";
import { SkyErrorDetails, type SkyErrorFamily } from "./SkyErrorDetails";

interface SkyOverheadCardProps {
  place: SkyPlace;
  payload: SkyOverheadResponse | null;
  isUpdating: boolean;
  requestedAsOf: string | null;
  error: string | null;
  onRetry?: () => void;
}

function overheadErrorFamily(error: string): SkyErrorFamily {
  if (error.startsWith("The local sky returned an unreadable result")) return "sky-malformed-response";
  if (error.startsWith("The local sky is temporarily unavailable")) return "sky-unavailable";
  if (error.startsWith("The local sky could not finish updating")) return "sky-network";
  if (error.startsWith("Too many local-sky requests")) return "sky-rate-limited";
  if (error.startsWith("The local sky request was rejected")) return "sky-request-rejected";
  return "sky-request-failed";
}

export function SkyOverheadCard({
  place,
  payload,
  isUpdating,
  requestedAsOf,
  error,
  onRetry,
}: SkyOverheadCardProps) {
  const precisionNote = getPlacePrecisionNote(place);
  const localTime = payload === null ? null : formatSkyLocalTime(payload);
  const showRows = error === null && payload !== null;

  return (
    <article className="lofi-target min-w-0 rounded-xl border border-border bg-surface p-4 shadow-sm sm:p-6">
      <h3 className="break-words font-serif text-xl font-semibold leading-6 tracking-tight text-foreground">
        Sky at {place.label}
      </h3>
      <p className="mt-2 break-words font-mono text-sm leading-normal tabular-nums text-foreground/75">
        Observer: {formatObserverCoordinates(place.lat, place.lng)}
      </p>
      {precisionNote !== null && <p className="mt-2 text-sm leading-normal text-foreground/75">{precisionNote}</p>}

      {localTime !== null && (
        <div className="mt-4 space-y-1 text-sm leading-normal text-foreground/80">
          <p className="font-mono tabular-nums">
            <span className="sr-only">Local absolute time: </span>
            {localTime.text}
          </p>
          <p className="break-words font-mono text-xs text-foreground/65">{localTime.timeZone}</p>
          {localTime.warning !== null && (
            <p className="font-sans text-sm leading-normal text-foreground/80">{localTime.warning}</p>
          )}
        </div>
      )}

      {isUpdating && (
        <div className="mt-4 space-y-2">
          <p role="status" aria-live="polite" className="text-sm leading-normal text-foreground/75">
            {payload === null
              ? "Finding the sky for this place…"
              : "Updating this place’s sky… Previous values remain until the new result arrives."}
          </p>
          {requestedAsOf !== null && (
            <p className="break-words font-mono text-sm leading-normal text-foreground/80">
              <span className="font-sans">Target shared instant (UTC): </span>
              <time dateTime={requestedAsOf}>{requestedAsOf}</time>
            </p>
          )}
        </div>
      )}

      {!isUpdating && error === null && payload === null && (
        <p role="status" className="mt-4 text-sm leading-normal text-foreground/75">
          Waiting for a shared sky instant and a visible panel. The global sky remains available.
        </p>
      )}

      {error !== null && (
        <div role="alert" className="mt-4 space-y-3 rounded-md border border-danger bg-surface-muted p-4">
          <p className="text-sm leading-normal text-foreground">{error} The global sky remains available.</p>
          <SkyErrorDetails family={overheadErrorFamily(error)} route="/api/sky/overhead" />
          {onRetry !== undefined && (
            <Button
              type="button"
              variant="outline"
              onClick={onRetry}
              className="min-h-11 focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              Try again
            </Button>
          )}
        </div>
      )}

      {showRows && (
        <ul aria-label="Physical bodies above and below the local horizon" className="mt-5 divide-y divide-border/70">
          {payload.bodies.map((position) => (
            <li
              key={position.body}
              data-testid="overhead-body-row"
              data-body={position.body}
              className="grid min-w-0 grid-cols-1 gap-1 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-baseline sm:gap-4"
            >
              <span className="text-sm font-semibold leading-normal text-foreground">{position.body}</span>
              <span className="flex min-w-0 flex-col font-mono text-sm leading-normal tabular-nums text-foreground/85 sm:items-end">
                <span>{formatHorizonState(position)}</span>
                <span>{formatCompassBearing(position.azimuthDeg)}</span>
              </span>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-5 space-y-2 border-t border-border/70 pt-4 text-xs text-foreground/70">
        <p>Geometric altitude with no weather/refraction adjustment.</p>
        <p>Above the horizon does not guarantee visibility in daylight, clouds or light pollution.</p>
        <p>Rahu and Ketu are orbital nodes, not physical objects in this view.</p>
      </div>
    </article>
  );
}
