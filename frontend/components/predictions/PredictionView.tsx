"use client";

import { useState } from "react";

import { PredictionOutput } from "@/components/predictions/PredictionOutput";
import { InsufficientTokensNotice } from "@/components/ai/InsufficientTokensNotice";
import { TokenPurchaseModal } from "@/components/subscription/TokenPurchaseModal";
import { Button } from "@/components/ui/Button";
import { CosmicBrewLoader } from "@/components/ui/CosmicBrewLoader";
import { GlassCard } from "@/components/ui/GlassCard";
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
      <GlassCard className="p-5 sm:p-6">
        <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold uppercase tracking-wider text-foreground/65">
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
              className="flex-wrap"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="prediction-question" className="text-sm font-medium text-foreground">
              Question <span className="text-foreground/55">(optional)</span>
            </label>
            <input
              id="prediction-question"
              type="text"
              value={question}
              maxLength={2000}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder="e.g. Should I change jobs this year?"
              className="rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm text-foreground placeholder:text-foreground/45 outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-accent/30"
            />
          </div>

          <Button
            type="submit"
            disabled={loading}
            isLoading={loading}
            className="self-start"
          >
            {loading ? "Consulting the stars…" : "Get prediction"}
          </Button>
        </form>
      </GlassCard>

      {loading && (
        <GlassCard glow className="p-2">
          <CosmicBrewLoader
            variant="compact"
            title="Consulting Planetary Transits..."
            subtitle={`Weaving ${category} yogas, dasha lords & sidereal timing`}
          />
        </GlassCard>
      )}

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
