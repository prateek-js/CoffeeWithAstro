"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { InsufficientTokensNotice } from "@/components/ai/InsufficientTokensNotice";
import { TokenPurchaseModal } from "@/components/subscription/TokenPurchaseModal";
import { Button } from "@/components/ui/Button";
import { GlassCard } from "@/components/ui/GlassCard";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { useYearlyReport } from "@/hooks/useYearlyReport";
import {
  type YearlyReportResult,
  framingLabel,
  yearBounds,
} from "@/lib/yearly-report";
import { HighlightCards } from "./HighlightCards";
import { LensSection } from "./LensSection";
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
      <div className="flex flex-wrap items-end justify-between gap-4">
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
          <p className="text-sm text-foreground/60">
            {framingLabel(
              year < new Date().getFullYear() ? "past" : year > new Date().getFullYear() ? "future" : "current",
            )}{" "}
            — each new year's report uses one AI credit; revisiting a year you already generated is free.
          </p>
        </div>
        <div className="flex items-center gap-2">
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

      {insufficientTokens && (
        <InsufficientTokensNotice onGetTokens={() => setIsPurchaseModalOpen(true)} />
      )}

      {error && (
        <p className="text-sm text-danger" role="alert" data-testid="yearly-report-error">
          {error}
        </p>
      )}

      {loading && !hasReport && (
        <GlassCard className="text-sm text-foreground/70" data-testid="yearly-report-loading">
          Reading your chart… interpreting the year…
        </GlassCard>
      )}

      {result && (
        <div className="flex flex-col gap-6">
          {result.degraded && (
            <GlassCard className="border-warning/40" data-testid="yearly-report-degraded-banner">
              <p className="text-sm text-warning">
                AI narrative unavailable — you were not charged. The factual timeline below is
                complete; try Regenerate for the written reading.
              </p>
            </GlassCard>
          )}

          <header>
            <SectionHeading
              title={`Your Yearly Report — ${result.year}`}
              subtitle={`${framingLabel(result.framing)} · chart for ${kundliName}`}
              as="h2"
            />
            <p className="mt-1 text-sm text-foreground/70" data-testid="yearly-report-identity">
              Moon sign (Rashi): <span className="font-medium">{result.identity.rashi}</span> ·
              Birth star (Nakshatra): <span className="font-medium">{result.identity.nakshatra}</span>{" "}
              (pada {result.identity.pada}) · Ascendant (Lagna):{" "}
              <span className="font-medium">{result.identity.lagna}</span> · Soul planet
              (Atmakaraka):{" "}
              <span className="font-medium">
                {result.identity.atmakaraka_planet} in {result.identity.atmakaraka_sign}
              </span>
            </p>
          </header>

          <section>
            <SectionHeading title="Year at a Glance" subtitle="What mattered, and where to look" as="h3" />
            <div className="mt-3">
              <HighlightCards highlights={result.highlights} />
            </div>
          </section>

          <LensSection
            title="The Parashari lens"
            subtitle="Dasha chapters, slow transits and Saturn's pressure"
            parashari={result.parashari}
          />

          <LensSection
            title="The Jaimini lens"
            subtitle="Sign periods and contacts on your life points"
            jaimini={result.jaimini}
          />

          <SynthesisSection body={result.synthesis?.body ?? null} />

          {result.rules_matches.length > 0 && (
            <section>
              <SectionHeading title="Chart findings" subtitle="Patterns the rules engine matched" as="h3" />
              <ul className="mt-2 flex flex-col gap-1 text-sm text-foreground/80" data-testid="yearly-report-rules">
                {result.rules_matches.map((match, index) => (
                  <li key={`${match.name}-${index}`}>
                    <span className="font-medium">{match.name}</span>
                    {match.summary ? ` — ${match.summary}` : ""}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      <TokenPurchaseModal
        isOpen={isPurchaseModalOpen}
        onClose={() => setIsPurchaseModalOpen(false)}
      />
    </div>
  );
}
