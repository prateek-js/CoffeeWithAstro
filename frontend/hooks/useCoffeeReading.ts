"use client";

import { useCallback, useState } from "react";

export interface CoffeeSymbol {
  symbol: string;
  meaning: string;
  zone?: "Rim" | "Body" | "Base";
}

export interface CoffeeQuotaState {
  freeQuestionsRemaining: number;
  tokenBalance: number;
}

interface CoffeeSuccessResponse {
  symbols: CoffeeSymbol[];
  summary: string;
  free_questions_remaining: number;
  token_balance: number;
}

export type CoffeeReadingOutcome =
  | { kind: "success" }
  | { kind: "quota_exhausted" }
  | { kind: "error"; message: string };

interface UseCoffeeReadingResult {
  reading: { symbols: CoffeeSymbol[]; summary: string } | null;
  quota: CoffeeQuotaState | null;
  loading: boolean;
  error: string | null;
  readCup: (kundliId: string, image: File) => Promise<CoffeeReadingOutcome>;
}

/**
 * Client-side state hook for the Coffee Cup Reader page (plan.md Task 35).
 *
 * Mirrors the `useBaristaChat` fetch-and-map pattern, adapted for a
 * multipart upload: POSTs the kundli id + image file as multipart form data
 * to `/api/coffee-reading` (which forwards the body to FastAPI), and on
 * success stores `{symbols, summary}` plus the updated quota state.
 *
 * A 402 `quota_exhausted` response is NOT surfaced as a generic error —
 * it's returned to the caller as an outcome so the page can open the
 * token-purchase modal instead (the same convention as Task 32).
 */
export function useCoffeeReading(): UseCoffeeReadingResult {
  const [reading, setReading] = useState<{
    symbols: CoffeeSymbol[];
    summary: string;
  } | null>(null);
  const [quota, setQuota] = useState<CoffeeQuotaState | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const readCup = useCallback(
    async (kundliId: string, image: File): Promise<CoffeeReadingOutcome> => {
      setError(null);
      setLoading(true);
      setReading(null);
      try {
        const formData = new FormData();
        formData.append("kundli_id", kundliId);
        formData.append("image", image);

        const response = await fetch("/api/coffee-reading", {
          method: "POST",
          body: formData,
        });

        if (response.status === 402) {
          setError(null);
          return { kind: "quota_exhausted" };
        }

        if (!response.ok) {
          const fallback =
            response.status === 401
              ? "Please sign in to read your cup."
              : response.status === 403
                ? "You do not have access to this kundli."
                : response.status === 404
                  ? "Kundli not found."
                  : response.status === 422
                    ? "That image can't be read — please use a JPEG or PNG under 5MB."
                    : "The reader couldn't interpret this cup. Please try again.";
          const data = (await response.json().catch(() => null)) as
            | { error?: string; detail?: string }
            | null;
          const message = data?.error ?? data?.detail ?? fallback;
          setError(message);
          return { kind: "error", message };
        }

        const data = (await response.json()) as CoffeeSuccessResponse;
        const result = { symbols: data.symbols, summary: data.summary };
        setReading(result);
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

  return { reading, quota, loading, error, readCup };
}
