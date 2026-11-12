"use client";

import { GlassCard } from "@/components/ui/GlassCard";
import { SectionHeading } from "@/components/ui/SectionHeading";

/**
 * The fused "Why did this happen?" block (plan YR-10 SynthesisSection) —
 * the AI's reconciliation of the two lenses. Hidden entirely when the
 * synthesis is absent (degraded responses), so the report never shows an
 * empty promise of an answer.
 */

export interface SynthesisSectionProps {
  body: string | null;
}

export function SynthesisSection({ body }: SynthesisSectionProps) {
  if (!body) {
    return null;
  }

  return (
    <section className="break-inside-avoid" data-testid="synthesis-section">
      <SectionHeading
        title="Why did this happen?"
        subtitle="Both lenses of your chart, read together"
        as="h2"
      />
      <GlassCard className="mt-3">
        <p className="whitespace-pre-line text-sm text-foreground/80" data-testid="synthesis-body">
          {body}
        </p>
      </GlassCard>
    </section>
  );
}
