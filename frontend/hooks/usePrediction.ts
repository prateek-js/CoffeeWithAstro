"use client";

import { useCallback, useState } from "react";

export interface IngressEvent {
  planet: string;
  from_sign: string;
  to_sign: string;
  date: string;
  /** TASK-005: all | career | relationships | health */
  category: string;
}

export interface SadeSatiRemedy {
  brew_method: string;
  bean_origin: string;
  mineral_note: string;
}

export interface SadeSatiAnalysis {
  status: "sade_sati" | "dhaiya" | "neutral";
  phase: string;
  house_from_moon: number;
  narrative: string;
  phase_key?: string | null;
  phase_number?: number;
  severity?: number;
  moon_sign?: string;
  saturn_sign?: string;
  start_date?: string | null;
  end_date?: string | null;
  remedy?: SadeSatiRemedy | null;
}

export interface PredictionData {
  kundli_id: string;
  category: string;
  narrative: string;
  ingresses: IngressEvent[];
  highlights: string[];
  /** Task 46: which tier/model produced the report. */
  engine: "premium_thinking" | "free_lite";
  free_questions_remaining: number;
  token_balance: number;
  sade_sati?: SadeSatiAnalysis | null;
}

export type PredictionOutcome =
  | { kind: "success" }
  | { kind: "quota_exhausted" }
  | { kind: "error"; message: string };

interface UsePredictionResult {
  result: PredictionData | null;
  loading: boolean;
  error: string | null;
  getPrediction: (category: string, question?: string) => Promise<PredictionOutcome>;
}

/**
 * Client-side state hook for the Prediction Engine page (plan.md Task 33).
 *
 * Mirrors the `useBaristaChat` fetch-and-map pattern: `getPrediction` POSTs
 * to `/api/prediction` and — on success — holds the response (narrative,
 * category highlights, real ingress list, updated quota).
 *
 * A 402 `quota_exhausted` response is NOT surfaced as a generic error:
 * it's returned to the caller as an outcome so `PredictionView` can open
 * the token-purchase modal instead, exactly like the chat page.
 */
export function usePrediction(kundliId: string): UsePredictionResult {
  const [result, setResult] = useState<PredictionData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const getPrediction = useCallback(
    async (category: string, question?: string): Promise<PredictionOutcome> => {
      setError(null);
      setLoading(true);
      try {
        const response = await fetch("/api/prediction", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            kundli_id: kundliId,
            category,
            ...(question && question.trim().length > 0 ? { question: question.trim() } : {}),
          }),
        });

        if (response.status === 402) {
          setError(null);
          return { kind: "quota_exhausted" };
        }

        if (!response.ok) {
          const fallback =
            response.status === 401
              ? "Please sign in to get a prediction."
              : response.status === 403
                ? "You do not have access to this kundli."
                : response.status === 404
                  ? "Kundli not found."
                  : "The Prediction Engine couldn't produce a reading. Please try again.";
          const data = (await response.json().catch(() => null)) as
            | { error?: string }
            | null;
          const message = data?.error ?? fallback;
          setError(message);
          return { kind: "error", message };
        }

        const data = (await response.json()) as PredictionData;
        setResult(data);
        return { kind: "success" };
      } catch {
        const message = "Network error — please try again.";
        setError(message);
        return { kind: "error", message };
      } finally {
        setLoading(false);
      }
    },
    // `kundliId` is stable per page.
    [kundliId],
  );

  return { result, loading, error, getPrediction };
}
