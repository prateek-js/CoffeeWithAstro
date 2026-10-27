"use client";

import { useState } from "react";

import { InsufficientTokensNotice } from "@/components/ai/InsufficientTokensNotice";
import { QuotaCounter } from "@/components/ai/QuotaCounter";
import { TokenPurchaseModal } from "@/components/subscription/TokenPurchaseModal";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { GlassCard } from "@/components/ui/GlassCard";
import type { UseJaiminiReadingResult } from "@/hooks/useJaiminiReading";

export interface JaiminiReadingProps {
  reading: UseJaiminiReadingResult;
}

/**
 * Jaimini AI life reading: one section per Chara Karaka, written from the
 * karaka's placement from the Lagna and the Karakamsa, the running Chara Dasha
 * and today's Jupiter/Saturn/Rahu/Ketu transits. Nothing is generated until
 * the user asks, because each reading uses one AI question.
 */
export function JaiminiReading({ reading }: JaiminiReadingProps) {
  const { result, quota, loading, error, generate } = reading;
  const [insufficientTokens, setInsufficientTokens] = useState(false);
  const [isPurchaseModalOpen, setIsPurchaseModalOpen] = useState(false);

  async function handleGenerate() {
    if (loading) return;
    setInsufficientTokens(false);
    const outcome = await generate();
    if (outcome.kind === "quota_exhausted") setInsufficientTokens(true);
  }

  const hasReading = result !== null && !result.degraded;

  return (
    <GlassCard className="flex flex-col gap-6 p-6 md:p-8" data-testid="jaimini-reading">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border/50 pb-4">
        <div className="max-w-2xl">
          <span className="text-xs font-bold uppercase tracking-widest text-primary">Jaimini</span>
          <h3 className="mt-1 text-2xl font-serif font-medium">Life reading</h3>
          <p className="mt-1 text-sm text-foreground/70">
            A reading for each Chara Karaka, from its place in your chart and from the Karakamsa, the
            Chara Dasha you are running, and where Jupiter, Saturn, Rahu and Ketu are today. Uses one AI
            question or token each time.
          </p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <Button
            type="button"
            onClick={handleGenerate}
            disabled={loading}
            data-testid="jaimini-reading-generate"
          >
            {loading ? "Reading your chart…" : hasReading ? "Regenerate reading" : "Generate my reading"}
          </Button>
          <QuotaCounter
            freeQuestionsRemaining={quota?.freeQuestionsRemaining ?? null}
            tokenBalance={quota?.tokenBalance ?? null}
          />
        </div>
      </div>

      {loading && (
        <p role="status" className="text-sm text-foreground/60">
          Reading the Chara Karakas against your Dasha and today&apos;s transits. This can take a moment.
        </p>
      )}

      {insufficientTokens && (
        <InsufficientTokensNotice onGetTokens={() => setIsPurchaseModalOpen(true)} />
      )}

      {error && (
        <p role="alert" className="text-sm text-danger" data-testid="jaimini-reading-error">
          {error}
        </p>
      )}

      {result?.degraded && !loading && (
        <p
          className="rounded-xl border border-border bg-surface-muted p-4 text-sm text-foreground/80"
          data-testid="jaimini-reading-degraded"
        >
          The AI reader is unavailable right now, so no reading was generated and nothing was charged.
          Please try again in a little while.
        </p>
      )}

      {hasReading && !loading && (
        <div className="flex flex-col gap-6" data-testid="jaimini-reading-result">
          <div className="flex flex-wrap items-center gap-2 text-sm text-foreground/70">
            <Badge variant="neutral">Chara Dasha: {result.current_dasha.sign}</Badge>
            <span>
              {result.current_dasha.start_date} – {result.current_dasha.end_date}
            </span>
          </div>

          {result.sections.map((section) => (
            <article key={section.key} data-testid={`jaimini-reading-${section.key}`}>
              <h4 className="font-serif text-lg font-bold text-foreground">{section.title}</h4>
              <div className="mt-2 flex flex-col gap-3 text-sm leading-relaxed text-foreground/80">
                {section.body
                  .split(/\n{2,}/)
                  .filter((paragraph) => paragraph.trim().length > 0)
                  .map((paragraph, index) => (
                    <p key={index}>{paragraph}</p>
                  ))}
              </div>
            </article>
          ))}

          <p className="text-xs leading-relaxed text-foreground/60">
            This reading is AI-generated guidance for reflection from traditional Jaimini rules, not a
            prediction of fixed outcomes and not a substitute for professional medical, legal, or
            financial advice.
          </p>
        </div>
      )}

      {!result && !loading && !error && !insufficientTokens && (
        <p className="text-sm text-foreground/60" data-testid="jaimini-reading-empty">
          Press &ldquo;Generate my reading&rdquo; to read your chart.
        </p>
      )}

      {isPurchaseModalOpen && (
        <TokenPurchaseModal isOpen onClose={() => setIsPurchaseModalOpen(false)} />
      )}
    </GlassCard>
  );
}
