"use client";

import { useCallback, useEffect, useState } from "react";

export interface CurrentMoonPhase {
  phase_name: string;
  illumination_percent: number;
  age_days: number;
  paksha: string;
  sign: string;
  nakshatra: string;
  nakshatra_pada: number;
}

export interface UpcomingMoonPhase {
  phase_name: string;
  exact_timestamp: string;
  sign: string;
  ritual_note: string;
}

export interface MoonCycleData {
  date: string;
  current_phase: CurrentMoonPhase;
  upcoming_phases: UpcomingMoonPhase[];
}

interface UseMoonCycleResult {
  moonCycle: MoonCycleData | null;
  loading: boolean;
  error: string | null;
  refetch: (date?: string) => Promise<void>;
}

/**
 * Fetches the current Moon phase and upcoming lunar phases (TASK-021).
 * Global and kundli-independent — no id param.
 */
export function useMoonCycle(initialDate?: string): UseMoonCycleResult {
  const [moonCycle, setMoonCycle] = useState<MoonCycleData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchMoonCycle = useCallback(async (targetDate?: string) => {
    setLoading(true);
    setError(null);

    try {
      const url = targetDate
        ? `/api/moon-cycle?date=${encodeURIComponent(targetDate)}`
        : `/api/moon-cycle`;

      const response = await fetch(url);

      if (!response.ok) {
        setError(
          response.status === 401
            ? "Please sign in to view the Moon cycle."
            : "Failed to load the Moon cycle. Please try again.",
        );
        setMoonCycle(null);
        return;
      }

      const data = (await response.json()) as MoonCycleData;
      setMoonCycle(data);
    } catch {
      setError("Failed to load the Moon cycle. Please try again.");
      setMoonCycle(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMoonCycle(initialDate);
  }, [fetchMoonCycle, initialDate]);

  return { moonCycle, loading, error, refetch: fetchMoonCycle };
}
