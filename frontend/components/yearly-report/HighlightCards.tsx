"use client";

import { GlassCard } from "@/components/ui/GlassCard";
import { type HighlightTag, formatWhen, tagLabel, tagStyle } from "@/lib/yearly-report";

/**
 * The "Year at a Glance" cards (plan YR-10 HighlightCards) — the section
 * a non-astrologer reads first. Deterministic fields always render; the
 * AI body appears when present — otherwise the driver line stands alone,
 * so degraded responses still read usefully.
 */

export interface HighlightCardsProps {
  highlights: Array<{
    id: string;
    title: string;
    when: string;
    lens: string;
    tag: HighlightTag;
    driver: string;
    body: string | null;
  }>;
}

export function HighlightCards({ highlights }: HighlightCardsProps) {
  if (!highlights.length) {
    return null;
  }

  return (
    <div
      className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
      data-spec-id="yearly-report-highlights"
      data-spec-label="Year at a Glance"
      data-testid="highlight-cards"
    >
      {highlights.map((card) => (
        <GlassCard key={card.id} className="break-inside-avoid" data-testid={`highlight-card-${card.id}`}>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-medium ${tagStyle(card.tag)}`}
              data-testid={`highlight-tag-${card.id}`}
            >
              {tagLabel(card.tag)}
            </span>
            <span className="text-xs text-foreground/60" data-testid={`highlight-when-${card.id}`}>
              {formatWhen(card.when)}
            </span>
          </div>
          <h4 className="mt-2 font-serif text-base font-semibold">{card.title}</h4>
          <p className="mt-1 text-sm text-foreground/80" data-testid={`highlight-driver-${card.id}`}>
            {card.body ?? card.driver}
          </p>
        </GlassCard>
      ))}
    </div>
  );
}
