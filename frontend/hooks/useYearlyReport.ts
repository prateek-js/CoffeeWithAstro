"use client";

import { useCallback, useState } from "react";

import type { YearlyReportResult } from "@/lib/yearly-report";

export interface YearlyReportQuota {
  freeQuestionsRemaining: number;
  tokenBalance: number;
}

export type YearlyReportOutcome =
  | { kind: "success"; cached: boolean }
  | { kind: "quota_exhausted" }
  | { kind: "error"; message: string };

export interface UseYearlyReportResult {
  /** Results per year — switching years back and forth never re-charges. */
  results: Record<number, YearlyReportResult>;
  quota: YearlyReportQuota | null;
  loading: boolean;
  error: string | null;
  generate: (year: number, opts?: { force?: boolean }) => Promise<YearlyReportOutcome>;
  clearError: () => void;
}

/**
 * Client-side state for the Yearly Report. Each successful `generate()`
 * costs one AI question, so results are cached **per year**: picking a
 * year back after browsing another shows the cached report without a new
 * fetch or charge. `generate(year, { force: true })` refetches and
 * replaces (Regenerate states that it costs a credit).
 *
 * A degraded response is NOT cached — the backend refunds the charge
 * (its quota snapshot predates the refund, so like useJaiminiReading the
 * quota state is not updated either), making the retry free.
 *
 * A 402 `quota_exhausted` is returned as an outcome, not an error, so the
 * view can open the token-purchase flow (the usePrediction convention).
 */
export function useYearlyReport(kundliId: string): UseYearlyReportResult {
  const [results, setResults] = useState<Record<number, YearlyReportResult>>({});
  const [quota, setQuota] = useState<YearlyReportQuota | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const clearError = useCallback(() => setError(null), []);

  const generate = useCallback(
    async (year: number, opts?: { force?: boolean }): Promise<YearlyReportOutcome> => {
      const cached = results[year];
      // A cached, non-degraded result for this year: no new charge unless forced.
      if (cached && !cached.degraded && !opts?.force) {
        return { kind: "success", cached: true };
      }

      setError(null);
      setLoading(true);
      try {
        const response = await fetch("/api/yearly-report", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ kundli_id: kundliId, year, regenerate: Boolean(opts?.force) }),
        });

        if (response.status === 402) {
          return { kind: "quota_exhausted" };
        }

        if (!response.ok) {
          const fallback =
            response.status === 401
              ? "Please sign in to generate a report."
              : response.status === 403
                ? "You do not have access to this kundli."
                : response.status === 404
                  ? "Kundli not found."
                  : response.status === 422
                    ? "That year is outside the range this chart covers. Pick a year between birth and five years ahead."
                    : "The report couldn't be generated. Please try again.";
          const data = (await response.json().catch(() => null)) as
            | { error?: string; detail?: unknown }
            | null;
          const message =
            typeof data?.detail === "string" ? data.detail : (data?.error ?? fallback);
          setError(message);
          return { kind: "error", message };
        }

        const data = (await response.json()) as YearlyReportResult;
        // A degraded response was refunded server-side — don't cache it
        // (the retry is free) and don't update the quota snapshot (it
        // predates the refund, mirroring useJaiminiReading).
        if (!data.degraded) {
          setResults((prev) => ({ ...prev, [year]: data }));
          setQuota({
            freeQuestionsRemaining: data.free_questions_remaining,
            tokenBalance: data.token_balance,
          });
        } else {
          setResults((prev) => {
            const next = { ...prev };
            delete next[year];
            return next;
          });
        }
        return { kind: "success", cached: false };
      } catch {
        const message = "Network error — please try again.";
        setError(message);
        return { kind: "error", message };
      } finally {
        setLoading(false);
      }
    },
    [kundliId, results],
  );

  return {
    results,
    quota,
    loading,
    error,
    generate,
    clearError,
  };
}
