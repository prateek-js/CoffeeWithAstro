"use client";

import { useState } from "react";

import type { IngressEvent } from "@/hooks/usePrediction";

/**
 * Transit timeline for the Prediction Engine page (plan.md Task 33):
 * renders the REAL ingress list returned by the backend's deterministic
 * ephemeris scan (`find_upcoming_ingresses`) — planet, from-sign, to-sign,
 * and date for each event. No transit data is hardcoded here; an empty
 * window simply renders the empty-state copy the backend contract implies.
 *
 * TASK-005: each event carries a `category` (all | career | relationships |
 * health) and filter tabs above the list narrow it client-side — no extra
 * round trip.
 */

export const TRANSIT_FILTERS = ["all", "career", "relationships", "health"] as const;

export interface TransitTimelineProps {
  ingresses: IngressEvent[];
}

export function TransitTimeline({ ingresses }: TransitTimelineProps) {
  const [filter, setFilter] = useState<string>("all");

  const filtered =
    filter === "all"
      ? ingresses
      : ingresses.filter((event) => event.category === filter);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter transits by category">
        {TRANSIT_FILTERS.map((option) => (
          <button
            key={option}
            type="button"
            role="tab"
            aria-selected={filter === option}
            data-testid={`transit-filter-${option}`}
            onClick={() => setFilter(option)}
            className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
              filter === option
                ? "bg-foreground text-background"
                : "border border-black/10 text-foreground/70 hover:bg-surface-muted dark:border-white/15"
            }`}
          >
            {option.charAt(0).toUpperCase() + option.slice(1)}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <p className="text-sm text-foreground/60">
          {filter === "all"
            ? "No major sign ingresses (Jupiter, Saturn, Rahu, Ketu) in the next 12 months."
            : `No ${filter} transits in the next 12 months.`}
        </p>
      ) : (
        <ol data-testid="transit-timeline" className="flex flex-col gap-2">
          {filtered.map((event, index) => (
            <li
              key={`${event.planet}-${event.date}-${index}`}
              data-testid="transit-event"
              data-category={event.category}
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
      )}
    </div>
  );
}
