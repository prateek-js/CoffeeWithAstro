"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { InsufficientTokensNotice } from "@/components/ai/InsufficientTokensNotice";
import { TokenPurchaseModal } from "@/components/subscription/TokenPurchaseModal";
import { Button } from "@/components/ui/Button";
import { CosmicBrewLoader } from "@/components/ui/CosmicBrewLoader";
import { GlassCard } from "@/components/ui/GlassCard";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { useYearlyReport } from "@/hooks/useYearlyReport";
import {
  type YearlyReportResult,
  detailSections,
  framingLabel,
  yearBounds,
} from "@/lib/yearly-report";
import { DetailSections } from "./DetailSections";
import { HighlightCards } from "./HighlightCards";
import { SynthesisSection } from "./SynthesisSection";
import { YearPicker } from "./YearPicker";
import { YearlyReportPrint } from "./YearlyReportPrint";

/**
 * Client-side orchestrator for the Yearly Report page (plan YR-10): owns
 * the useYearlyReport state, the year picker, and the report rendering.
 * A 402 `quota_exhausted` shows the insufficient-tokens notice whose CTA
 * opens the token-purchase modal (the PredictionView wiring).
 */

export interface YearlyReportViewProps {
  kundliId: string;
  kundliName: string;
  birthYear: number;
}

export function YearlyReportView({ kundliId, kundliName, birthYear }: YearlyReportViewProps) {
  const { results, quota, loading, error, generate, clearError } = useYearlyReport(kundliId);
  const [year, setYear] = useState(() => new Date().getFullYear());
  const [isPurchaseModalOpen, setIsPurchaseModalOpen] = useState(false);
  const [insufficientTokens, setInsufficientTokens] = useState(false);

  const bounds = yearBounds(birthYear, new Date());
  const result: YearlyReportResult | null = results[year] ?? null;
  const hasCached = Boolean(result && !result.degraded);
  const hasReport = Boolean(result); // degraded reports still render (facts only)

  // Load the selected year's report when it isn't cached yet. Effects
  // can't await, so the outcome is handled here: 402 opens the purchase
  // flow, errors surface through the hook's error state.
  useEffect(() => {
    if (hasCached) {
      return;
    }
    let cancelled = false;
    setInsufficientTokens(false);
    generate(year).then((outcome) => {
      if (cancelled) return;
      if (outcome.kind === "quota_exhausted") {
        setInsufficientTokens(true);
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year, hasCached]);

  async function handleRegenerate() {
    setInsufficientTokens(false);
    const outcome = await generate(year, { force: true });
    if (outcome.kind === "quota_exhausted") {
      setInsufficientTokens(true);
    }
  }

  return (
    <div data-spec-id="yearly-report" data-spec-label="Yearly Report" className="flex flex-col gap-6">
      {/* Control Toolbar */}
      <GlassCard className="p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-col gap-2">
            <YearPicker
              value={year}
              min={bounds.min}
              max={bounds.max}
              onChange={(next) => {
                clearError();
                setYear(next);
              }}
              disabled={loading}
            />
            <p className="text-xs text-foreground/65">
              {framingLabel(
                year < new Date().getFullYear() ? "past" : year > new Date().getFullYear() ? "future" : "current",
              )}{" "}
              — each new year&rsquo;s report uses one AI credit; revisiting a year you already generated is free.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {hasCached && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleRegenerate}
                disabled={loading}
                data-testid="yearly-report-regenerate"
              >
                {loading ? "Regenerating…" : "Regenerate (1 credit)"}
              </Button>
            )}
            <YearlyReportPrint
              result={result}
              kundliName={kundliName}
              disabled={!hasReport || loading}
            />
          </div>
        </div>
      </GlassCard>

      {insufficientTokens && (
        <InsufficientTokensNotice onGetTokens={() => setIsPurchaseModalOpen(true)} />
      )}

      {error && (
        <GlassCard className="border-danger/30 bg-danger/5 p-4">
          <p className="text-sm text-danger" role="alert" data-testid="yearly-report-error">
            {error}
          </p>
        </GlassCard>
      )}

      {loading && !hasReport && (
        <GlassCard glow className="p-2" data-testid="yearly-report-loading">
          <CosmicBrewLoader
            title={`Brewing Your ${year} Yearly Report...`}
            subtitle="Reading your chart and mapping out the year"
          />
        </GlassCard>
      )}

      {result && (
        <div className="flex flex-col gap-8">
          {result.degraded && (
            <GlassCard className="border-warning/40 bg-warning/5 p-4" data-testid="yearly-report-degraded-banner">
              <p className="text-sm text-warning">
                The written report is unavailable right now — you were not charged. The year at a
                glance below is complete; try Regenerate for the full write-up.
              </p>
            </GlassCard>
          )}

          <GlassCard glow className="p-5 sm:p-6">
            <SectionHeading
              title={`Your Yearly Report — ${result.year}`}
              subtitle={`${framingLabel(result.framing)} · chart for ${kundliName}`}
              as="h2"
            />
          </GlassCard>

          <section>
            <SectionHeading title="Year at a Glance" subtitle="What mattered, and where to look" as="h3" />
            <div className="mt-3">
              <HighlightCards highlights={result.highlights} />
            </div>
          </section>

          <DetailSections sections={detailSections(result)} />

          <SynthesisSection body={result.synthesis?.body ?? null} />
        </div>
      )}

      <TokenPurchaseModal
        isOpen={isPurchaseModalOpen}
        onClose={() => setIsPurchaseModalOpen(false)}
      />
    </div>
  );
}
