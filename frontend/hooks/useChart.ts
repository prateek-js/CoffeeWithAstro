"use client";

import { useCallback, useEffect, useState } from "react";

import { decryptChartPayload } from "@/lib/chart-crypto";
import {
  toChartData,
  type ChartData,
  type HouseSystem,
  type RawChartData,
} from "@/types/chart";

interface UseChartResult {
  chart: ChartData | null;
  loading: boolean;
  error: string | null;
  houseSystem: HouseSystem;
  setHouseSystem: (houseSystem: HouseSystem) => void;
}

/**
 * Fetches chart data for a kundli via the `/api/chart/[id]` proxy route.
 *
 * Owns the `house_system` selector state: changing it re-fetches the chart
 * (a new `house_system` produces different house cusps/Chalit placements).
 * Switching between chart *views* (North/South/Dasha/KP) is a separate,
 * purely local concern handled by `ChartTabs` from the single `chart` value
 * this hook already holds — it never triggers another fetch.
 */
export function useChart(kundliId: string): UseChartResult {
  const [houseSystem, setHouseSystem] = useState<HouseSystem>("P");
  const [chart, setChart] = useState<ChartData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchChart = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch(
        `/api/chart/${kundliId}?house_system=${houseSystem}`,
      );

      if (!response.ok) {
        setError(
          response.status === 401
            ? "Please sign in to view this chart."
            : response.status === 403
              ? "You do not have access to this chart."
              : response.status === 404
                ? "Kundli not found."
                : "Failed to load chart. Please try again.",
        );
        setChart(null);
        return;
      }

      const buf = await response.arrayBuffer();
      const raw = await decryptChartPayload<RawChartData>(buf, kundliId);
      setChart(toChartData(raw));
    } catch {
      setError("Failed to load chart. Please try again.");
      setChart(null);
    } finally {
      setLoading(false);
    }
  }, [kundliId, houseSystem]);

  useEffect(() => {
    fetchChart();
  }, [fetchChart]);

  return { chart, loading, error, houseSystem, setHouseSystem };
}
