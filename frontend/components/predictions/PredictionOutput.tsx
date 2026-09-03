"use client";

import { QuotaCounter } from "@/components/ai/QuotaCounter";
import { TransitTimeline } from "@/components/predictions/TransitTimeline";
import type { PredictionData } from "@/hooks/usePrediction";

/**
 * Result rendering for the Prediction Engine page (plan.md Task 33):
 * the AI narrative, the category-specific highlight chips, the quota
 * counter (updated from the response), and the real transit timeline.
 *
 * Task 46: also surfaces the tier basis — which engine produced the
 * report ("premium_thinking" = PREMIUM tier with the thinking model and
 * premium-marked rules; "free_lite" = FREE tier with the instant/lite
 * model and free-marked rules).
 */

export const ENGINE_LABELS: Record<PredictionData["engine"], string> = {
  premium_thinking: "Premium — Deep Thinking analysis",
  free_lite: "Free — Instant analysis",
};

export interface PredictionOutputProps {
  result: PredictionData;
}

export function PredictionOutput({ result }: PredictionOutputProps) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">
          Forecast — <span className="capitalize">{result.category}</span>
        </h2>
        <QuotaCounter
          freeQuestionsRemaining={result.free_questions_remaining}
          tokenBalance={result.token_balance}
        />
      </div>

      <div
        data-testid="prediction-engine-badge"
        className="rounded-full bg-surface-muted px-3 py-1 text-xs self-start"
      >
        {ENGINE_LABELS[result.engine]}
      </div>

      <div
        data-testid="prediction-narrative"
        className="rounded-lg border border-black/10 p-4 text-sm leading-relaxed dark:border-white/15"
      >
        {result.narrative}
      </div>

      {result.highlights.length > 0 && (
        <ul data-testid="prediction-highlights" className="flex flex-wrap gap-2">
          {result.highlights.map((highlight, index) => (
            <li
              key={`${index}-${highlight}`}
              className="rounded-full bg-surface-muted px-3 py-1 text-xs"
            >
              {highlight}
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold">Upcoming transits (next 12 months)</h3>
        <TransitTimeline ingresses={result.ingresses} />
      </div>
    </div>
  );
}
