"use client";

import { useCallback, useState } from "react";

export interface DreamYamaInfo {
  yama_number: number;
  yama_name: string;
  night_start: string;
  night_end: string;
  yama_start: string;
  yama_end: string;
  is_daytime: boolean;
  fallback: boolean;
}

export interface DreamResult {
  yama: DreamYamaInfo;
  interpretation: string;
  omens: string[];
  remedy: string | null;
  kundli_enriched: boolean;
  free_questions_remaining: number;
  token_balance: number;
}

export interface DreamQuotaState {
  freeQuestionsRemaining: number;
  tokenBalance: number;
}

export interface DreamInput {
  dreamText: string;
  dreamDatetime: string; // ISO datetime
  location: string;
  kundliId?: string;
  daytimeDream: boolean;
  recalledLate: boolean;
  afterNightmare: boolean;
  sick: boolean;
  dreamerRole: "ordinary" | "scholar_priest" | "ruler_leader";
}

export type DreamOutcome =
  | { kind: "success" }
  | { kind: "quota_exhausted" }
  | { kind: "error"; message: string };

interface UseDreamInterpretResult {
  result: DreamResult | null;
  quota: DreamQuotaState | null;
  loading: boolean;
  error: string | null;
  interpret: (input: DreamInput) => Promise<DreamOutcome>;
}

/**
 * Client-side state hook for the Dream Interpreter page (TASK-010).
 *
 * Mirrors the `useCoffeeReading` fetch-and-map pattern: POSTs the dream
 * payload as JSON to `/api/dream/interpret` (which forwards to FastAPI),
 * and on success stores the Yama + interpretation + updated quota state.
 * A 402 `quota_exhausted` is NOT a generic error — it returns an outcome
 * so the page can open the token-purchase modal (the same convention as
 * the Coffee Reader and Barista Chat).
 */
export function useDreamInterpret(): UseDreamInterpretResult {
  const [result, setResult] = useState<DreamResult | null>(null);
  const [quota, setQuota] = useState<DreamQuotaState | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const interpret = useCallback(
    async (input: DreamInput): Promise<DreamOutcome> => {
      setError(null);
      setLoading(true);
      setResult(null);
      try {
        const response = await fetch("/api/dream/interpret", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            dream_text: input.dreamText,
            dream_datetime: input.dreamDatetime,
            location: input.location,
            kundli_id: input.kundliId || undefined,
            daytime_dream: input.daytimeDream,
            recalled_late: input.recalledLate,
            after_nightmare: input.afterNightmare,
            sick: input.sick,
            dreamer_role: input.dreamerRole,
          }),
        });

        if (response.status === 402) {
          setError(null);
          return { kind: "quota_exhausted" };
        }

        if (!response.ok) {
          const fallback =
            response.status === 401
              ? "Please sign in to interpret your dream."
              : response.status === 404
                ? "Kundli not found."
                : response.status === 403
                  ? "You do not have access to this kundli."
                  : response.status === 422
                    ? "The dream details are incomplete or the location could not be resolved — dream text needs at least 20 characters and a real place."
                    : "The interpreter couldn't read this dream. Please try again.";
          const data = (await response.json().catch(() => null)) as
            | { error?: string; detail?: string }
            | null;
          const message = data?.error ?? data?.detail ?? fallback;
          setError(message);
          return { kind: "error", message };
        }

        const data = (await response.json()) as DreamResult;
        setResult(data);
        setQuota({
          freeQuestionsRemaining: data.free_questions_remaining,
          tokenBalance: data.token_balance,
        });
        return { kind: "success" };
      } catch {
        const message = "Network error — please try again.";
        setError(message);
        return { kind: "error", message };
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  return { result, quota, loading, error, interpret };
}
