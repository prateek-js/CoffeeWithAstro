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

const TAG_ACCENT_BORDER: Record<HighlightTag, string> = {
  strong: "border-l-2 border-l-success",
  watchful: "border-l-2 border-l-warning",
  moderate: "border-l-2 border-l-primary",
};

const LENS_LABEL: Record<string, string> = {
  parashari: "Parashari",
  jaimini: "Jaimini",
  both: "Dual lens",
};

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
        <GlassCard
          key={card.id}
          className={`break-inside-avoid p-5 ${TAG_ACCENT_BORDER[card.tag]}`}
          data-testid={`highlight-card-${card.id}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/40 pb-2.5">
            <div className="flex items-center gap-2">
              <span
                className={`rounded px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${tagStyle(card.tag)}`}
                data-testid={`highlight-tag-${card.id}`}
              >
                {tagLabel(card.tag)}
              </span>
              <span className="text-[11px] font-medium text-foreground/50">
                {LENS_LABEL[card.lens] ?? card.lens}
              </span>
            </div>
            <span
              className="font-mono text-xs tabular-nums text-foreground/65"
              data-testid={`highlight-when-${card.id}`}
            >
              {formatWhen(card.when)}
            </span>
          </div>

          <h4 className="mt-3 font-serif text-lg font-semibold leading-snug text-foreground">
            {card.title}
          </h4>
          <p
            className="mt-2 text-sm leading-relaxed text-foreground/80"
            data-testid={`highlight-driver-${card.id}`}
          >
            {card.body ?? card.driver}
          </p>
        </GlassCard>
      ))}
    </div>
  );
}
