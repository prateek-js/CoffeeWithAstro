"use client";

import { useRef, useState, type JSX } from "react";
import { CompassIcon } from "@/components/chrome/HomeIcons";

import { useOverheadSky } from "@/hooks/useOverheadSky";
import type { SkyPlace } from "@/lib/local-sky-contract";
import { SkyLocationSearch } from "./SkyLocationSearch";
import { SkyOverheadCard } from "./SkyOverheadCard";

const QUICK_CITIES: readonly SkyPlace[] = [
  { label: "Bengaluru, Karnataka, India", lat: 12.9715987, lng: 77.5945667, placeKind: "locality" },
  { label: "Mumbai, Maharashtra, India", lat: 19.0759837, lng: 72.8776559, placeKind: "locality" },
  { label: "New Delhi, Delhi, India", lat: 28.6139391, lng: 77.2090212, placeKind: "locality" },
  { label: "London, United Kingdom", lat: 51.5072178, lng: -0.1275862, placeKind: "locality" },
  { label: "New York, United States", lat: 40.7127753, lng: -74.0059728, placeKind: "locality" },
];

export function LocalCosmicSky(props: { date: Date | null; isLive: boolean }): JSX.Element {
  const { date, isLive } = props;
  const sectionRef = useRef<HTMLElement>(null);
  const [selectedPlace, setSelectedPlace] = useState<SkyPlace | null>(null);
  const [retryToken, setRetryToken] = useState(0);
  const sky = useOverheadSky({
    place: selectedPlace,
    asOf: date,
    isLive,
    targetRef: sectionRef,
    retryToken,
  });

  return (
    <section
      ref={sectionRef}
      aria-labelledby="local-sky-heading"
      className="space-y-5 rounded-3xl border border-border/75 bg-surface/65 p-5 sm:p-6"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="max-w-2xl">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-primary">
            <CompassIcon className="h-3.5 w-3.5" />
            <span>Optional · Local Horizon Check</span>
          </div>
          <h3
            id="local-sky-heading"
            className="mt-1.5 font-serif text-xl font-semibold tracking-tight text-foreground sm:text-2xl"
          >
            The sky over your chosen place
          </h3>
          <p className="mt-1.5 text-sm leading-relaxed text-foreground/70">
            Want to know which planets are actually up in the sky over your city right now? Global
            rashi and nakshatra positions do not change with place, but what sits above or below
            your local horizon depends on where you stand.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-foreground/55">Quick preview:</span>
        {QUICK_CITIES.map((city) => {
          const shortName = city.label.split(",")[0];
          const isActive = selectedPlace?.label === city.label;
          return (
            <button
              key={city.label}
              type="button"
              onClick={() => setSelectedPlace(city)}
              aria-pressed={isActive}
              className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                isActive
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border/80 bg-background/70 text-foreground/80 hover:border-primary/50 hover:text-foreground"
              }`}
            >
              {shortName}
            </button>
          );
        })}
      </div>

      <SkyLocationSearch selectedPlace={selectedPlace} onSelectPlace={setSelectedPlace} />

      {selectedPlace ? (
        <SkyOverheadCard
          place={selectedPlace}
          payload={sky.payload}
          isUpdating={sky.isUpdating}
          requestedAsOf={sky.requestedAsOf}
          error={sky.error}
          onRetry={() => setRetryToken((count) => count + 1)}
        />
      ) : (
        <p className="rounded-xl border border-dashed border-border/70 bg-background/40 px-4 py-3 text-xs leading-relaxed text-foreground/65">
          Pick one of the quick cities above or search for your town to see which of the 7
          classical planets are currently above your horizon and which compass direction to look.
        </p>
      )}
    </section>
  );
}
