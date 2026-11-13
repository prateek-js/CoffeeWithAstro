"use client";

import { GlassCard } from "@/components/ui/GlassCard";
import { SectionHeading } from "@/components/ui/SectionHeading";

/**
 * The "Why did this happen?" block (plan YR-10 SynthesisSection) —
 * the AI's plain-language summary of the year. Hidden entirely when the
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
        subtitle="The big picture, in plain language"
        as="h2"
      />
      <GlassCard glow className="mt-3 border-l-2 border-l-primary p-6">
        <p
          className="max-w-prose whitespace-pre-line text-[15px] leading-relaxed text-foreground/90"
          data-testid="synthesis-body"
        >
          {body}
        </p>
      </GlassCard>
    </section>
  );
}
