"use client";

import { useCallback, useEffect, useState } from "react";

export interface PanchangData {
  kundli_id: string;
  date: string;
  tithi: string;
  tithi_num: number;
  nakshatra: string;
  nakshatra_num: number;
  yoga: string;
  yoga_num: number;
  current_hora: string;
  hora_start: string;
  hora_end: string;
  energy_barometers: {
    focus: number;
    creativity: number;
    serenity: number;
    vitality: number;
  };
}

interface UsePanchangResult {
  panchang: PanchangData | null;
  loading: boolean;
  error: string | null;
  refetch: (date?: string) => Promise<void>;
}

/**
 * Fetches Panchang and Energy Barometer data for a given date (TASK-002).
 */
export function usePanchang(kundliId: string, initialDate?: string): UsePanchangResult {
  const [panchang, setPanchang] = useState<PanchangData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchPanchang = useCallback(async (targetDate?: string) => {
    setLoading(true);
    setError(null);

    try {
      const url = targetDate
        ? `/api/daily-brew/${kundliId}/panchang?date=${encodeURIComponent(targetDate)}`
        : `/api/daily-brew/${kundliId}/panchang`;

      const response = await fetch(url);

      if (!response.ok) {
        setError(
          response.status === 401
            ? "Please sign in to view your cosmic panchang."
            : response.status === 403
              ? "You do not have access to this kundli."
              : response.status === 404
                ? "Kundli not found."
                : "Failed to load cosmic panchang. Please try again.",
        );
        setPanchang(null);
        return;
      }

      const data = (await response.json()) as PanchangData;
      setPanchang(data);
    } catch {
      setError("Failed to load cosmic panchang. Please try again.");
      setPanchang(null);
    } finally {
      setLoading(false);
    }
  }, [kundliId]);

  useEffect(() => {
    fetchPanchang(initialDate);
  }, [fetchPanchang, initialDate]);

  return { panchang, loading, error, refetch: fetchPanchang };
}
