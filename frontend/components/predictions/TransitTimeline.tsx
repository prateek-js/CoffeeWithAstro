"use client";

import type { IngressEvent } from "@/hooks/usePrediction";

/**
 * Transit timeline for the Prediction Engine page (plan.md Task 33):
 * renders the REAL ingress list returned by the backend's deterministic
 * ephemeris scan (`find_upcoming_ingresses`) — planet, from-sign, to-sign,
 * and date for each event. No transit data is hardcoded here; an empty
 * window simply renders the empty-state copy the backend contract implies.
 */
export interface TransitTimelineProps {
  ingresses: IngressEvent[];
}

export function TransitTimeline({ ingresses }: TransitTimelineProps) {
  if (ingresses.length === 0) {
    return (
      <p className="text-sm text-foreground/60">
        No major sign ingresses (Jupiter, Saturn, Rahu, Ketu) in the next 12 months.
      </p>
    );
  }

  return (
    <ol data-testid="transit-timeline" className="flex flex-col gap-2">
      {ingresses.map((event, index) => (
        <li
          key={`${event.planet}-${event.date}-${index}`}
          data-testid="transit-event"
          className="flex items-baseline justify-between gap-3 rounded-lg border border-black/10 px-3 py-2 text-sm dark:border-white/15"
        >
          <span>
            <span className="font-semibold">{event.planet}</span>{" "}
            <span className="text-foreground/70">
              {event.from_sign} &rarr; {event.to_sign}
            </span>
          </span>
          <time className="shrink-0 text-foreground/60">{event.date}</time>
        </li>
      ))}
    </ol>
  );
}
