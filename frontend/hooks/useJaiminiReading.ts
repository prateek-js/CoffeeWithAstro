"use client";

import { useCallback, useState } from "react";

export interface JaiminiReadingSection {
  key: string;
  title: string;
  body: string;
}

export interface JaiminiReadingResult {
  sections: JaiminiReadingSection[];
  /** True when the AI provider was unavailable; the sections then hold a notice, not a reading. */
  degraded: boolean;
  current_dasha: { sign: string; start_date: string; end_date: string };
  free_questions_remaining: number;
  token_balance: number;
}

export interface JaiminiReadingQuota {
  freeQuestionsRemaining: number;
  tokenBalance: number;
}

export type JaiminiReadingOutcome =
  | { kind: "success" }
  | { kind: "quota_exhausted" }
  | { kind: "error"; message: string };

export interface UseJaiminiReadingResult {
  result: JaiminiReadingResult | null;
  quota: JaiminiReadingQuota | null;
  loading: boolean;
  error: string | null;
  generate: () => Promise<JaiminiReadingOutcome>;
}

/**
 * Client-side state for the Jaimini AI reading. Each `generate()` call costs
 * one AI question, so the hook is owned by the chart page (not the tab) to
 * keep a generated reading when the user switches tabs. A 402
 * `quota_exhausted` is returned as an outcome, not an error, so the view can
 * open the token-purchase flow (the same convention as the dream interpreter).
 */
export function useJaiminiReading(kundliId: string): UseJaiminiReadingResult {
  const [result, setResult] = useState<JaiminiReadingResult | null>(null);
  const [quota, setQuota] = useState<JaiminiReadingQuota | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const generate = useCallback(async (): Promise<JaiminiReadingOutcome> => {
    setError(null);
    setLoading(true);
    try {
      const response = await fetch("/api/jaimini/reading", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kundli_id: kundliId }),
      });

      if (response.status === 402) {
        return { kind: "quota_exhausted" };
      }

      if (!response.ok) {
        const fallback =
          response.status === 401
            ? "Please sign in to generate a reading."
            : response.status === 404
              ? "Kundli not found."
              : response.status === 403
                ? "You do not have access to this kundli."
                : response.status === 422
                  ? "This chart doesn't have the Jaimini data a reading needs yet. Reload the chart to recompute it."
                  : "The reading couldn't be generated. Please try again.";
        const data = (await response.json().catch(() => null)) as
          | { error?: string; detail?: unknown }
          | null;
        const message =
          typeof data?.detail === "string" ? data.detail : (data?.error ?? fallback);
        setError(message);
        return { kind: "error", message };
      }

      const data = (await response.json()) as JaiminiReadingResult;
      setResult(data);
      // A degraded response is refunded server-side, but its quota snapshot predates the refund.
      if (!data.degraded) {
        setQuota({
          freeQuestionsRemaining: data.free_questions_remaining,
          tokenBalance: data.token_balance,
        });
      }
      return { kind: "success" };
    } catch {
      const message = "Network error — please try again.";
      setError(message);
      return { kind: "error", message };
    } finally {
      setLoading(false);
    }
  }, [kundliId]);

  return { result, quota, loading, error, generate };
}
