"use client";

import { useState } from "react";

import { PredictionOutput } from "@/components/predictions/PredictionOutput";
import { InsufficientTokensNotice } from "@/components/ai/InsufficientTokensNotice";
import { TokenPurchaseModal } from "@/components/subscription/TokenPurchaseModal";
import { usePrediction } from "@/hooks/usePrediction";
import { Tabs } from "@/components/ui/Tabs";

/**
 * Client-side orchestrator for the Prediction Engine page (plan.md Task 33):
 * owns the `usePrediction` state, the category/question form, and the result
 * rendering. A 402 `quota_exhausted` response shows an inline
 * insufficient-tokens notice whose CTA opens Task 21's `TokenPurchaseModal`.
 */

export interface PredictionViewProps {
  kundliId: string;
}

const PREDICTION_CATEGORIES = [
  "career",
  "relationships",
  "health",
  "finances",
  "spirituality",
] as const;

export function PredictionView({ kundliId }: PredictionViewProps) {
  const { result, loading, error, getPrediction } = usePrediction(kundliId);
  const [category, setCategory] = useState<string>(PREDICTION_CATEGORIES[0]);
  const [question, setQuestion] = useState("");
  const [isPurchaseModalOpen, setIsPurchaseModalOpen] = useState(false);
  const [insufficientTokens, setInsufficientTokens] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) {
      return;
    }
    setInsufficientTokens(false);
    const outcome = await getPrediction(category, question);
    if (outcome.kind === "quota_exhausted") {
      setInsufficientTokens(true);
    }
  }

  return (
    <div data-spec-id="prediction-engine" data-spec-label="Prediction Engine" className="flex flex-col gap-6">
      <form className="flex flex-col gap-3" onSubmit={handleSubmit}>
        <div className="flex flex-col gap-1">
          <label className="text-sm font-medium mb-1">
            Category
          </label>
          <Tabs
            items={PREDICTION_CATEGORIES.map((option) => ({
              id: option,
              label: option.charAt(0).toUpperCase() + option.slice(1),
            }))}
            active={category}
            onChange={setCategory}
            size="sm"
            className="mb-2 flex-wrap"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="prediction-question" className="text-sm font-medium">
            Question <span className="text-foreground/60">(optional)</span>
          </label>
          <input
            id="prediction-question"
            type="text"
            value={question}
            maxLength={2000}
            onChange={(event) => setQuestion(event.target.value)}
            placeholder="e.g. Should I change jobs this year?"
            className="rounded-lg border border-black/10 bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-accent dark:border-white/15"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="self-start rounded-lg bg-foreground px-4 py-2 text-sm font-medium text-background disabled:opacity-50"
        >
          {loading ? "Consulting the stars…" : "Get prediction"}
        </button>
      </form>

      {insufficientTokens && (
        <InsufficientTokensNotice onGetTokens={() => setIsPurchaseModalOpen(true)} />
      )}

      {error && <p className="text-sm text-danger">{error}</p>}

      {result && !loading && <PredictionOutput result={result} />}

      <TokenPurchaseModal
        isOpen={isPurchaseModalOpen}
        onClose={() => setIsPurchaseModalOpen(false)}
      />
    </div>
  );
}
