"use client";

import { useCallback, useRef, useState } from "react";
import { SkyLocationSearch } from "@/components/home/SkyLocationSearch";
import { SkyOverheadCard } from "@/components/home/SkyOverheadCard";
import { useOverheadSky } from "@/hooks/useOverheadSky";
import type { SkyPlace } from "@/lib/local-sky-contract";

interface LocalCosmicSkyProps {
  date: Date | null;
  isLive: boolean;
}

export function LocalCosmicSky({ date, isLive }: LocalCosmicSkyProps) {
  const rootRef = useRef<HTMLElement>(null);
  const [selectedPlace, setSelectedPlace] = useState<SkyPlace | null>(null);
  const [retryToken, setRetryToken] = useState(0);
  const selectPlace = useCallback((place: SkyPlace) => {
    setSelectedPlace(place);
    setRetryToken(0);
  }, []);
  const retry = useCallback(() => setRetryToken((token) => token + 1), []);
  const { payload, isUpdating, error, requestedAsOf } = useOverheadSky({
    place: selectedPlace,
    asOf: date,
    isLive,
    targetRef: rootRef,
    retryToken,
  });

  return (
    <section ref={rootRef} aria-labelledby="local-cosmic-sky-heading" className="min-w-0 w-full space-y-5">
      <div className="max-w-prose space-y-2">
        <h2 id="local-cosmic-sky-heading" className="font-serif text-2xl font-semibold leading-7 tracking-tight text-foreground">
          The sky over your chosen place
        </h2>
        <p className="text-sm leading-normal text-foreground/75">
          Enter a city, state or country to see which physical planets are above its horizon. Global rashi and nakshatra positions do not change with place; this separate panel describes only the chosen local horizon.
        </p>
      </div>

      <SkyLocationSearch selectedPlace={selectedPlace} onSelectPlace={selectPlace} />

      {selectedPlace !== null && (
        <SkyOverheadCard
          place={selectedPlace}
          payload={payload}
          isUpdating={isUpdating}
          requestedAsOf={requestedAsOf}
          error={error}
          onRetry={retry}
        />
      )}
    </section>
  );
}
