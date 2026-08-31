"use client";

import { useCallback, useEffect, useState } from "react";

export interface DailyBrewData {
  kundli_id: string;
  generated_at: string;

  sun_sign: string;
  roast_archetype: string;
  flavor_notes: string[];

  moon_sign: string;
  energy_weather: string;

  mahadasha_lord: string;
  antardasha_lord: string;
  planetary_governor: string;

  current_hora_planet: string;
  current_hora_start: string;
  current_hora_end: string;
  hora_is_day: boolean;
  hora_fallback: boolean;

  auspicious_planet: string;
  auspicious_window_start: string;
  auspicious_window_end: string;
  auspicious_window_is_current: boolean;
}

interface UseDailyBrewResult {
  brew: DailyBrewData | null;
  loading: boolean;
  error: string | null;
}

/**
 * Fetches the Daily Brew profile for a kundli via the `/api/daily-brew/[id]`
 * proxy route (plan.md Task 29). Mirrors `useChart`'s fetch-and-map
 * pattern: local loading/error state, a single fetch on mount (no
 * parameters to re-trigger a re-fetch, unlike `useChart`'s house-system
 * selector).
 */
export function useDailyBrew(kundliId: string): UseDailyBrewResult {
  const [brew, setBrew] = useState<DailyBrewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchBrew = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch(`/api/daily-brew/${kundliId}`);

      if (!response.ok) {
        setError(
          response.status === 401
            ? "Please sign in to view your daily brew."
            : response.status === 403
              ? "You do not have access to this kundli."
              : response.status === 404
                ? "Kundli not found."
                : "Failed to load your daily brew. Please try again.",
        );
        setBrew(null);
        return;
      }

      const data = (await response.json()) as DailyBrewData;
      setBrew(data);
    } catch {
      setError("Failed to load your daily brew. Please try again.");
      setBrew(null);
    } finally {
      setLoading(false);
    }
  }, [kundliId]);

  useEffect(() => {
    fetchBrew();
  }, [fetchBrew]);

  return { brew, loading, error };
}
