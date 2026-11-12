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
  return (
    <section className="break-inside-avoid" data-testid="lens-section">
      <SectionHeading title={title} subtitle={subtitle} as="h2" />

      {parashari && (
        <div className="mt-3 flex flex-col gap-4">
          <GlassCard>
            <h3 className="text-sm font-semibold">Dasha chapters this year (Vimshottari periods)</h3>
            <table className="mt-2 w-full text-sm" data-testid="parashari-periods">
              <tbody>
                {parashari.periods.map((period, index) => (
                  <tr key={`${period.level}-${period.lord}-${period.start}-${index}`} className="break-inside-avoid border-b border-border/40 last:border-0">
                    <td className="py-1 pr-3 text-foreground/60">{LEVEL_LABELS[period.level] ?? period.level}</td>
                    <td className="py-1 pr-3 font-medium">{period.lord}</td>
                    <td className="py-1 text-foreground/70">
                      {formatWhen(period.start)} → {formatWhen(period.end)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </GlassCard>

          {parashari.transits.length > 0 && (
            <GlassCard>
              <h3 className="text-sm font-semibold">Slow planets changing sign (transits)</h3>
              <table className="mt-2 w-full text-sm" data-testid="parashari-transits">
                <tbody>
                  {parashari.transits.map((event, index) => (
                    <tr key={`${event.planet}-${event.date}-${index}`} className="break-inside-avoid border-b border-border/40 last:border-0">
                      <td className="py-1 pr-3 font-medium">{event.planet}</td>
                      <td className="py-1 pr-3 text-foreground/70">
                        {event.from_sign} → {event.to_sign}
                      </td>
                      <td className="py-1 pr-3 text-foreground/60">{formatWhen(event.date)}</td>
                      <td className="py-1 text-foreground/60">
                        house {event.house_from_lagna} from Lagna, {event.house_from_moon} from Moon
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </GlassCard>
          )}

          <GlassCard>
            <h3 className="text-sm font-semibold">Saturn's pressure (Sade Sati status)</h3>
            <p className="mt-1 text-sm text-foreground/80" data-testid="parashari-sade-sati">
              Start of year: {parashari.sade_sati.phase_at_start}. End of year:{" "}
              {parashari.sade_sati.phase_at_end}.
              {parashari.sade_sati.changed ? " The phase changed during the year." : " No phase change during the year."}
            </p>
          </GlassCard>
        </div>
      )}

      {jaimini && (
        <div className="mt-3 flex flex-col gap-4">
          <GlassCard>
            <h3 className="text-sm font-semibold">Sign periods this year (Chara Dasha)</h3>
            <table className="mt-2 w-full text-sm" data-testid="jaimini-chara-dasha">
              <tbody>
                {jaimini.chara_dasha.map((row, index) => (
                  <tr key={`${row.level}-${row.sign}-${row.start}-${index}`} className="break-inside-avoid border-b border-border/40 last:border-0">
                    <td className="py-1 pr-3 text-foreground/60">{LEVEL_LABELS[row.level] ?? row.level}</td>
                    <td className="py-1 pr-3 font-medium">{row.sign}</td>
                    <td className="py-1 pr-3 text-foreground/70">
                      {formatWhen(row.start)} → {formatWhen(row.end)}
                    </td>
                    <td className="py-1 text-foreground/60">house {row.house_from_lagna} from Lagna</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </GlassCard>

          {jaimini.gochar.length > 0 && (
            <GlassCard>
              <h3 className="text-sm font-semibold">Sign contacts on your life points (Jaimini gochar)</h3>
              <ul className="mt-2 flex flex-col gap-1 text-sm" data-testid="jaimini-gochar">
                {jaimini.gochar.map((trigger, index) => (
                  <li key={`${trigger.karaka}-${trigger.planet}-${trigger.starts_on}-${index}`} className="break-inside-avoid">
                    <span className="font-medium">
                      {trigger.planet} {trigger.relation} the {KARAKA_LABELS[trigger.karaka] ?? trigger.karaka} point
                      ({trigger.karaka})
                    </span>
                    <span className="text-foreground/70">
                      {" "}
                      — {trigger.kind === "success" ? "supportive" : "demanding"} {formatWhen(trigger.starts_on)} to{" "}
                      {formatWhen(trigger.ends_on)}
                    </span>
                  </li>
                ))}
              </ul>
            </GlassCard>
          )}
        </div>
      )}

      {/* AI narrative sections — empty when degraded. */}
      <div className="mt-4 flex flex-col gap-4" data-testid="lens-sections">
        {(parashari?.sections ?? jaimini?.sections ?? []).map((section) => (
          <GlassCard key={section.key}>
            <h3 className="font-serif text-base font-semibold">{section.title}</h3>
            <p className="mt-1 whitespace-pre-line text-sm text-foreground/80">{section.body}</p>
          </GlassCard>
        ))}
      </div>
    </section>
  );
}
