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
  const renderSadeSati = () => {
    if (!result.sade_sati) return null;
    const analysis = result.sade_sati;
    const { status, phase, house_from_moon, narrative } = analysis;

    let bgClass = "bg-surface border-border";
    let textClass = "text-foreground";
    let title = "Saturn Transit Analysis";

    if (status === "sade_sati") {
      bgClass = "bg-amber-500/5 border-amber-500/30";
      textClass = "text-amber-500";
      title = "Active Sade Sati Transit (7.5 Years)";
    } else if (status === "dhaiya") {
      bgClass = "bg-purple-500/5 border-purple-500/30";
      textClass = "text-purple-400";
      title = "Active Shani Dhaiya Transit (2.5 Years)";
    } else {
      bgClass = "bg-emerald-500/5 border-emerald-500/20";
      textClass = "text-emerald-500";
      title = "Sade Sati & Dhaiya Inactive";
    }

    return (
      <div className={`rounded-lg border p-4 flex flex-col gap-2 ${bgClass}`}>
        <div className="flex justify-between items-start gap-4">
          <div>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-foreground/50">
              Saturn Transit Weather
            </span>
            <h3 className="text-base font-serif font-semibold mt-0.5">
              {title}
            </h3>
          </div>
          <span className={`text-[10px] uppercase font-mono px-2 py-0.5 rounded border bg-surface whitespace-nowrap ${textClass} border-current/20`}>
            {status === "neutral" ? "Clear" : phase}
          </span>
        </div>

        <p className="text-xs text-foreground/80 leading-relaxed mt-1">
          {narrative}
        </p>

        {status !== "neutral" && (
          <>
            {analysis.start_date && analysis.end_date && (
              <div className="flex items-baseline gap-2 text-xs text-foreground/70">
                <span className="font-medium">Window:</span>
                <span className="font-mono">
                  {analysis.start_date} → {analysis.end_date}
                </span>
                {typeof analysis.severity === "number" && analysis.severity > 0 && (
                  <span className="text-[10px] font-mono uppercase">
                    severity {"●".repeat(analysis.severity)}
                  </span>
                )}
              </div>
            )}

            {analysis.remedy && (
              <div
                data-testid="sade-sati-remedy"
                className="rounded-md bg-surface/60 border border-border/40 p-3 mt-1 flex flex-col gap-1"
              >
                <span className="text-[10px] font-semibold uppercase tracking-wider text-foreground/50">
                  Artisanal Coffee Remedy
                </span>
                <p className="text-xs text-foreground/80">
                  <span className="font-medium">Brew:</span> {analysis.remedy.brew_method}
                </p>
                <p className="text-xs text-foreground/80">
                  <span className="font-medium">Bean:</span> {analysis.remedy.bean_origin}
                </p>
                <p className="text-xs text-foreground/80">
                  <span className="font-medium">Note:</span> {analysis.remedy.mineral_note}
                </p>
              </div>
            )}

            <div className="text-[10px] text-foreground/50 font-light mt-1 border-t border-border/30 pt-2">
              Saturn is currently transiting the {house_from_moon}th house relative to your Natal Moon.
            </div>
          </>
        )}
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif text-xl font-semibold text-foreground">
            Forecast — <span className="capitalize">{result.category}</span>
          </h2>
          <p
            data-testid="prediction-engine-badge"
            className="mt-0.5 text-xs font-medium text-foreground/60"
          >
            {ENGINE_LABELS[result.engine]}
          </p>
        </div>
        <QuotaCounter
          freeQuestionsRemaining={result.free_questions_remaining}
          tokenBalance={result.token_balance}
        />
      </div>

      <div
        data-testid="prediction-narrative"
        className="rounded-xl border border-border bg-surface/80 p-5 text-sm leading-relaxed text-foreground/90"
      >
        {result.narrative}
      </div>

      {result.highlights.length > 0 && (
        <ul data-testid="prediction-highlights" className="grid gap-2 sm:grid-cols-2">
          {result.highlights.map((highlight, index) => (
            <li
              key={`${index}-${highlight}`}
              className="rounded-lg border border-border/70 border-l-2 border-l-accent bg-surface-muted/60 px-3 py-2 text-xs text-foreground/85"
            >
              {highlight}
            </li>
          ))}
        </ul>
      )}

      {renderSadeSati()}

      <div className="flex flex-col gap-2">
        <h3 className="font-serif text-base font-semibold text-foreground">
          Upcoming transits (next 12 months)
        </h3>
        <TransitTimeline ingresses={result.ingresses} />
      </div>
    </div>
  );
}
