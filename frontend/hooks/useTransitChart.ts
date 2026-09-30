"use client";

import { useCallback, useEffect, useState } from "react";

import { decryptChartPayload } from "@/lib/chart-crypto";
import { todayIsoDate } from "@/lib/transit-events";
import {
  toChartData,
  type ChartData,
  type HouseSystem,
  type RawChartData,
} from "@/types/chart";

interface UseTransitChartResult {
  /** Chart data for `transit_date = today`; `transit_planets` is always present. */
  chart: ChartData | null;
  loading: boolean;
  error: string | null;
  /** The ISO date the transit snapshot is for ("today" when fetched). */
  transitDate: string;
}

/**
 * Fetches today's transit chart for a kundli through the same
 * `/api/chart/[id]` proxy as `useChart`, adding `transit_date` so the route
 * forwards to FastAPI's `POST /chart` (its GET endpoint never computes
 * transits). The response's `transit_planets` is today's real planetary
 * positions; the natal `planets`/`chalit` stay the kundli's own, which is
 * what makes overlaying transits onto the natal houses possible.
 *
 * Deliberately **not** merged into `useChart`: the two fetches hit separate
 * backend cache slots, and every non-transit consumer (natal tabs, 3D
 * viewer, dossier export) would otherwise pay for a transit computation it
 * never renders. The Transit tab is the only consumer, so it lazily fetches
 * on mount of `ChartTabs`' transit branch — mirroring how `ThreeDChartViewer`
 * owns its own data concerns inside the tab set.
 *
 * No date picker here (TASK-035's timeline owns that); this always fetches
 * "today", and re-fetches when the house system changes.
 */
export function useTransitChart(
  kundliId: string,
  houseSystem: HouseSystem,
): UseTransitChartResult {
  const [chart, setChart] = useState<ChartData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [transitDate] = useState(() => todayIsoDate());

  const fetchTransitChart = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch(
        `/api/chart/${kundliId}?house_system=${houseSystem}&transit_date=${transitDate}`,
      );

      if (!response.ok) {
        setError(
          response.status === 401
            ? "Please sign in to view this chart."
            : response.status === 403
              ? "You do not have access to this chart."
              : response.status === 404
                ? "Kundli not found."
                : "Failed to load transit positions. Please try again.",
        );
        setChart(null);
        return;
      }

      const buf = await response.arrayBuffer();
      const raw = await decryptChartPayload<RawChartData>(buf, kundliId);
      setChart(toChartData(raw));
    } catch {
      setError("Failed to load transit positions. Please try again.");
      setChart(null);
    } finally {
      setLoading(false);
    }
  }, [kundliId, houseSystem, transitDate]);

  useEffect(() => {
    fetchTransitChart();
  }, [fetchTransitChart]);

  return { chart, loading, error, transitDate };
}
