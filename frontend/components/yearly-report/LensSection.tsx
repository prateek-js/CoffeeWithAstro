"use client";

import { GlassCard } from "@/components/ui/GlassCard";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { type ParashariLens, type JaiminiLens, formatWhen } from "@/lib/yearly-report";

/**
 * One lens of the Yearly Report (plan YR-10 LensSection): the
 * deterministic facts table (dasha periods / ingresses / Sade Sati, or
 * Chara Dasha / gochar) plus the AI's narrative sections. Plain-language
 * headings with the astro term in parentheses.
 */

const KARAKA_LABELS: Record<string, string> = {
  AK: "soul & direction",
  AmK: "career & advisers",
  BK: "siblings & mentors",
  MK: "home & mother",
  PK: "children & intellect",
  GK: "obstacles & health",
  DK: "spouse & partnership",
};

const LEVEL_LABELS: Record<string, string> = {
  maha: "Mahadasha",
  antar: "Antardasha",
  pratyantar: "Pratyantar",
};

export interface LensSectionProps {
  title: string;
  subtitle: string;
  parashari?: ParashariLens;
  jaimini?: JaiminiLens;
}

export function LensSection({ title, subtitle, parashari, jaimini }: LensSectionProps) {
  const sections = parashari?.sections ?? jaimini?.sections ?? [];

  return (
    <section
      className="break-inside-avoid rounded-2xl border border-border/70 bg-surface/40 p-5 sm:p-6"
      data-testid="lens-section"
    >
      <SectionHeading title={title} subtitle={subtitle} as="h2" />

      {parashari && (
        <div className="mt-5 flex flex-col gap-4">
          <GlassCard className="p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border/50 pb-2.5">
              <h3 className="font-serif text-base font-semibold text-foreground">
                Dasha chapters this year
              </h3>
              <span className="text-xs text-foreground/55">Vimshottari periods</span>
            </div>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full text-left text-sm" data-testid="parashari-periods">
                <thead>
                  <tr className="border-b border-border/60 text-[11px] uppercase tracking-wider text-foreground/50">
                    <th className="py-2 pr-4 font-medium">Level</th>
                    <th className="py-2 pr-4 font-medium">Lord</th>
                    <th className="py-2 font-medium">Active Window</th>
                  </tr>
                </thead>
                <tbody>
                  {parashari.periods.map((period, index) => (
                    <tr
                      key={`${period.level}-${period.lord}-${period.start}-${index}`}
                      className="break-inside-avoid border-b border-border/35 last:border-0"
                    >
                      <td className="py-2 pr-4 text-xs font-medium text-foreground/65">
                        {LEVEL_LABELS[period.level] ?? period.level}
                      </td>
                      <td className="py-2 pr-4 font-semibold text-foreground">{period.lord}</td>
                      <td className="py-2 font-mono text-xs tabular-nums text-foreground/75">
                        {formatWhen(period.start)} → {formatWhen(period.end)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </GlassCard>

          <div className="grid gap-4 lg:grid-cols-12">
            {parashari.transits.length > 0 && (
              <GlassCard className="p-5 lg:col-span-8">
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border/50 pb-2.5">
                  <h3 className="font-serif text-base font-semibold text-foreground">
                    Slow planets changing sign
                  </h3>
                  <span className="text-xs text-foreground/55">Planetary ingresses</span>
                </div>
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full text-left text-sm" data-testid="parashari-transits">
                    <thead>
                      <tr className="border-b border-border/60 text-[11px] uppercase tracking-wider text-foreground/50">
                        <th className="py-2 pr-3 font-medium">Planet</th>
                        <th className="py-2 pr-3 font-medium">Transition</th>
                        <th className="py-2 pr-3 font-medium">Date</th>
                        <th className="py-2 font-medium">Placement</th>
                      </tr>
                    </thead>
                    <tbody>
                      {parashari.transits.map((event, index) => (
                        <tr
                          key={`${event.planet}-${event.date}-${index}`}
                          className="break-inside-avoid border-b border-border/35 last:border-0"
                        >
                          <td className="py-2 pr-3 font-semibold text-foreground">{event.planet}</td>
                          <td className="py-2 pr-3 text-foreground/85">
                            {event.from_sign} → {event.to_sign}
                          </td>
                          <td className="py-2 pr-3 font-mono text-xs tabular-nums text-foreground/70">
                            {formatWhen(event.date)}
                          </td>
                          <td className="py-2 text-xs text-foreground/65">
                            house {event.house_from_lagna} from Lagna, {event.house_from_moon} from Moon
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </GlassCard>
            )}

            <GlassCard className={`p-5 ${parashari.transits.length > 0 ? "lg:col-span-4" : "lg:col-span-12"}`}>
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border/50 pb-2.5">
                <h3 className="font-serif text-base font-semibold text-foreground">
                  Saturn&rsquo;s pressure
                </h3>
                <span className="text-xs text-foreground/55">Sade Sati</span>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-foreground/85" data-testid="parashari-sade-sati">
                Start of year: <span className="font-semibold text-foreground">{parashari.sade_sati.phase_at_start}</span>.{" "}
                End of year: <span className="font-semibold text-foreground">{parashari.sade_sati.phase_at_end}</span>.
                {parashari.sade_sati.changed
                  ? " The phase changed during the year."
                  : " No phase change during the year."}
              </p>
            </GlassCard>
          </div>
        </div>
      )}

      {jaimini && (
        <div className="mt-5 flex flex-col gap-4">
          <GlassCard className="p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border/50 pb-2.5">
              <h3 className="font-serif text-base font-semibold text-foreground">
                Sign periods this year
              </h3>
              <span className="text-xs text-foreground/55">Chara Dasha</span>
            </div>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full text-left text-sm" data-testid="jaimini-chara-dasha">
                <thead>
                  <tr className="border-b border-border/60 text-[11px] uppercase tracking-wider text-foreground/50">
                    <th className="py-2 pr-4 font-medium">Level</th>
                    <th className="py-2 pr-4 font-medium">Sign</th>
                    <th className="py-2 pr-4 font-medium">Active Window</th>
                    <th className="py-2 font-medium">House</th>
                  </tr>
                </thead>
                <tbody>
                  {jaimini.chara_dasha.map((row, index) => (
                    <tr
                      key={`${row.level}-${row.sign}-${row.start}-${index}`}
                      className="break-inside-avoid border-b border-border/35 last:border-0"
                    >
                      <td className="py-2 pr-4 text-xs font-medium text-foreground/65">
                        {LEVEL_LABELS[row.level] ?? row.level}
                      </td>
                      <td className="py-2 pr-4 font-semibold text-foreground">{row.sign}</td>
                      <td className="py-2 pr-4 font-mono text-xs tabular-nums text-foreground/75">
                        {formatWhen(row.start)} → {formatWhen(row.end)}
                      </td>
                      <td className="py-2 text-xs text-foreground/65">
                        house {row.house_from_lagna} from Lagna
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </GlassCard>

          {jaimini.gochar.length > 0 && (
            <GlassCard className="p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border/50 pb-2.5">
                <h3 className="font-serif text-base font-semibold text-foreground">
                  Sign contacts on your life points
                </h3>
                <span className="text-xs text-foreground/55">Jaimini gochar</span>
              </div>
              <ul className="mt-3 grid gap-2.5 sm:grid-cols-2" data-testid="jaimini-gochar">
                {jaimini.gochar.map((trigger, index) => {
                  const isSuccess = trigger.kind === "success";
                  return (
                    <li
                      key={`${trigger.karaka}-${trigger.planet}-${trigger.starts_on}-${index}`}
                      className={`break-inside-avoid rounded-xl border border-border/60 bg-surface-muted/40 p-3 text-sm ${
                        isSuccess ? "border-l-2 border-l-success" : "border-l-2 border-l-warning"
                      }`}
                    >
                      <span className="font-medium text-foreground">
                        {trigger.planet} {trigger.relation} the {KARAKA_LABELS[trigger.karaka] ?? trigger.karaka} point (
                        {trigger.karaka})
                      </span>
                      <span className="block pt-1 font-mono text-xs tabular-nums text-foreground/70">
                        {" "}
                        — {isSuccess ? "supportive" : "demanding"} {formatWhen(trigger.starts_on)} to{" "}
                        {formatWhen(trigger.ends_on)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </GlassCard>
          )}
        </div>
      )}

      {/* AI narrative sections — empty when degraded. */}
      <div
        className={
          sections.length > 1
            ? "mt-5 grid gap-4 md:grid-cols-2"
            : "mt-5 flex flex-col gap-4"
        }
        data-testid="lens-sections"
      >
        {sections.map((section, index) => (
          <GlassCard key={section.key} className="p-5">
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
