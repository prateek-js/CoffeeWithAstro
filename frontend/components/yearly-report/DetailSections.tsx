"use client";

import { GlassCard } from "@/components/ui/GlassCard";
import { SectionHeading } from "@/components/ui/SectionHeading";
import type { ReportSection } from "@/lib/yearly-report";

/**
 * The written part of the Yearly Report: the AI's narrative sections under
 * one neutral heading. Renders nothing when there are no sections
 * (degraded responses), so the report never shows an empty promise.
 */

export interface DetailSectionsProps {
  sections: ReportSection[];
}

export function DetailSections({ sections }: DetailSectionsProps) {
  if (!sections.length) {
    return null;
  }

  return (
    <section
      className="break-inside-avoid rounded-2xl border border-border/70 bg-surface/40 p-5 sm:p-6"
      data-testid="detail-sections"
    >
      <SectionHeading
        title="Your year in detail"
        subtitle="What to expect and where to focus"
        as="h2"
      />
      <div
        className={
          sections.length > 1
            ? "mt-5 grid gap-4 md:grid-cols-2"
            : "mt-5 flex flex-col gap-4"
        }
      >
        {sections.map((section, index) => (
          <GlassCard key={`${section.key}-${index}`} className="p-5">
            <div className="flex items-baseline gap-2.5 border-b border-border/40 pb-2">
              <span className="font-mono text-xs font-semibold tabular-nums text-accent">
                {String(index + 1).padStart(2, "0")}
              </span>
              <h3 className="font-serif text-base font-semibold text-foreground">{section.title}</h3>
            </div>
            <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-foreground/85">
              {section.body}
            </p>
          </GlassCard>
        ))}
      </div>
    </section>
  );
}
