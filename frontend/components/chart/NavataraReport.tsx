"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { Badge, type BadgeVariant } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import {
  CYCLES,
  NAKSHATRAS,
  buildRecommendations,
  nakshatraIdsForLord,
  ordinal,
  type MatrixPlacement,
  type NavataraCaution,
  type NavataraHighlight,
  type NavataraWarning,
  type OverallRiskLevel,
  type TaraDefinition,
  type TaraWindow,
} from "@/lib/navatara";
import { buildNavataraReportData, type NavataraReportData } from "@/lib/navatara-chart";
import type { ChartData } from "@/types/chart";

const PLANET_GLYPHS: Record<string, string> = {
  Sun: "☉",
  Moon: "☽",
  Mars: "♂",
  Mercury: "☿",
  Jupiter: "♃",
  Venus: "♀",
  Saturn: "♄",
  Rahu: "☊",
  Ketu: "☋",
};

const RISK_LABELS: Record<OverallRiskLevel, { label: string; variant: BadgeVariant }> = {
  SAFE: { label: "Clear", variant: "success" },
  CAUTION: { label: "Caution", variant: "neutral" },
  HIGH_ALERT: { label: "High alert", variant: "warning" },
  CRITICAL: { label: "Critical", variant: "danger" },
};

// Naidhana is red; Vipat/Pratyak use the theme's warning (orange/amber) token.
function taraVariant(definition: TaraDefinition): BadgeVariant {
  if (definition.type === "BENEFIC") return "success";
  if (definition.type === "NEUTRAL") return "neutral";
  return definition.index === 7 ? "danger" : "warning";
}

const NATURE_LABELS: Record<TaraDefinition["type"], string> = {
  BENEFIC: "Benefic",
  MALEFIC: "Malefic",
  NEUTRAL: "Neutral",
};

function chipLabel(placement: MatrixPlacement): string {
  if (placement.kind !== "transit") return placement.label;
  return `${PLANET_GLYPHS[placement.planet] ?? ""} ${placement.planet}`.trim();
}

function formatGenerated(date: Date): string {
  return date.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
}

interface BodyProps {
  data: NavataraReportData;
  kundliName?: string;
  transitStatus: "ready" | "loading" | "error" | "missing";
  /** Print layout: no glow. */
  print?: boolean;
  /** Shown under the title (print copy only). */
  generatedOn?: string;
}

function Stat({ label, children, testId }: { label: string; children: ReactNode; testId?: string }) {
  return (
    <div className="flex flex-col gap-1" data-testid={testId}>
      <span className="text-xs font-medium uppercase tracking-wider text-foreground/60">{label}</span>
      <span className="text-sm font-semibold text-foreground">{children}</span>
    </div>
  );
}

function TaraWindows({ windows }: { windows: TaraWindow[] }) {
  if (windows.length === 0) return null;
  return (
    <ul className="mt-2 flex flex-col gap-0.5 text-xs text-foreground/75" data-testid="navatara-windows">
      {windows.map((window) => (
        <li key={window.label} data-testid="navatara-window">
          <span className="font-semibold text-foreground">{window.label}:</span> {window.range}
          {window.remaining && <span className="ml-1 font-medium text-primary">({window.remaining})</span>}
        </li>
      ))}
    </ul>
  );
}

function WarningCard({ warning }: { warning: NavataraWarning }) {
  const critical = warning.severity === "CRITICAL";
  const tone = critical
    ? "border-danger/50 bg-danger/10"
    : "border-warning/50 bg-warning/10";
  // A Dasha lord rules a star in every cycle, so only transits get a cycle.
  const cycleLabel = warning.source === "TRANSIT" ? ` · ${warning.cycleName}` : "";
  return (
    <article
      className={`break-inside-avoid rounded-xl border p-4 ${tone}`}
      data-testid="navatara-warning"
      data-category={warning.category}
      data-severity={warning.severity}
    >
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={critical ? "danger" : "warning"}>
          {critical ? "Critical" : "High warning"} · {warning.category} (Tara {warning.taraIndex})
        </Badge>
        <span className="text-xs text-foreground/60">
          {warning.planetOrDasha}
          {cycleLabel}
        </span>
      </div>
      <h4 className="mt-2 text-base font-semibold text-foreground">{warning.headline}</h4>
      <TaraWindows windows={warning.windows} />
      <p className="mt-1 text-sm leading-relaxed text-foreground/80">{warning.detailedMessage}</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-danger">Avoid</p>
          <ul className="mt-1 list-disc pl-4 text-sm text-foreground/80">
            {warning.doAndDont.avoid.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-success">Recommended</p>
          <ul className="mt-1 list-disc pl-4 text-sm text-foreground/80">
            {warning.doAndDont.recommended.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      </div>
    </article>
  );
}

function HighlightCard({ highlight }: { highlight: NavataraHighlight }) {
  return (
    <article
      className="break-inside-avoid rounded-xl border border-success/40 bg-success/10 p-4"
      data-testid="navatara-highlight"
      data-peak={highlight.isPeak}
    >
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="success">
          {highlight.taraName} (Tara {highlight.taraIndex})
        </Badge>
        {highlight.isPeak && <Badge variant="accent">Peak</Badge>}
      </div>
      <h4 className="mt-2 text-sm font-semibold text-foreground">{highlight.headline}</h4>
      <TaraWindows windows={highlight.windows} />
      <p className="mt-1 text-sm leading-relaxed text-foreground/80">{highlight.detailedMessage}</p>
    </article>
  );
}

function CautionCard({ caution }: { caution: NavataraCaution }) {
  return (
    <article className="break-inside-avoid rounded-xl border border-border bg-surface-muted p-4" data-testid="navatara-caution">
      <h4 className="text-sm font-semibold text-foreground">{caution.headline}</h4>
      <TaraWindows windows={caution.windows} />
      <p className="mt-1 text-sm leading-relaxed text-foreground/80">{caution.detailedMessage}</p>
    </article>
  );
}

function NavataraReportBody({ data, kundliName, transitStatus, print = false, generatedOn }: BodyProps) {
  const { alerts, matrix, activeDasha, transitMoon, energyRating } = data;
  const { goAhead, holdOff } = buildRecommendations(alerts);
  const risk = RISK_LABELS[alerts.overallRiskLevel];
  const hasActiveFindings =
    alerts.warnings.length > 0 || alerts.favorableHighlights.length > 0 || alerts.cautions.length > 0;

  const transitMoonText =
    transitMoon !== null
      ? `${transitMoon.nakshatraName} (${ordinal(transitMoon.taraIndex)} Tara)`
      : transitStatus === "loading"
        ? "Loading…"
        : "Unavailable";

  const notes: string[] = [];
  if (!data.hasDasha) notes.push("Dasha data is unavailable for this chart, so Dasha alerts are skipped.");
  if (transitStatus === "loading") notes.push("Loading today's transits…");
  else if (transitStatus === "error" || transitStatus === "missing")
    notes.push("Live transit data is unavailable, so Gochar alerts are skipped. The base Navatara table is still accurate.");

  return (
    <div className="flex flex-col gap-6">
      <section
        className="rounded-xl border border-border bg-surface p-5"
        data-testid="navatara-header"
        aria-label="Navatara summary"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-serif text-xl font-bold text-foreground">Navatara Chakra</h3>
            {(kundliName || generatedOn) && (
              <p className="text-sm text-foreground/70">
                {[kundliName, generatedOn && `Generated ${generatedOn}`].filter(Boolean).join(" · ")}
              </p>
            )}
          </div>
          <Badge variant={risk.variant} data-testid="navatara-risk-level">
            Overall: {risk.label}
          </Badge>
        </div>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Janam Nakshatra" testId="navatara-natal-moon">
            {data.natalMoonNakshatraName}{" "}
            <span className="font-normal text-foreground/60">({data.natalMoonNakshatraLord})</span>
          </Stat>
          <Stat label="Mahadasha / Antardasha" testId="navatara-dasha">
            <span>{activeDasha ? `${activeDasha.mahadashaLord} / ${activeDasha.antardashaLord}` : "Unavailable"}</span>
            {activeDasha?.mahadashaYearRange && (
              <span className="block mt-1 text-[11px] font-normal leading-tight text-foreground/75">
                <span className="font-semibold text-primary">MD:</span> {activeDasha.mahadashaYearRange}
                {activeDasha.antardashaDateRange && (
                  <span className="block mt-0.5">
                    <span className="font-semibold text-primary">AD:</span> {activeDasha.antardashaDateRange}
                    {activeDasha.antardashaRemainingText && (
                      <span className="ml-1 text-foreground/60 font-medium">
                        ({activeDasha.antardashaRemainingText})
                      </span>
                    )}
                  </span>
                )}
              </span>
            )}
          </Stat>
          <Stat label="Transit Moon" testId="navatara-transit-moon">
            <span>{transitMoonText}</span>
            {data.transitMoonTiming?.durationRemainingText && (
              <span className="block mt-1 text-[11px] font-normal leading-tight text-foreground/75">
                <span className="font-medium text-primary">
                  {data.transitMoonTiming.durationRemainingText}
                </span>
                <span className="text-foreground/60"> · until {data.transitMoonTiming.exitDate}</span>
              </span>
            )}
          </Stat>
          <div className="flex flex-col gap-1" data-testid="navatara-energy">
            <span className="text-xs font-medium uppercase tracking-wider text-foreground/60">
              Today&apos;s Energy Rating
            </span>
            {energyRating && transitMoon ? (
              <Badge
                variant={taraVariant(matrix[energyRating.taraIndex - 1].definition)}
                className="w-fit whitespace-normal text-left"
                data-testid="navatara-energy-badge"
              >
                {energyRating.summary}
              </Badge>
            ) : (
              <span className="text-sm font-semibold text-foreground">Unavailable</span>
            )}
          </div>
        </div>
      </section>

      {notes.length > 0 && (
        <div className="rounded-xl border border-border bg-surface-muted p-3 text-sm text-foreground/70" data-testid="navatara-notes">
          {notes.map((note) => (
            <p key={note}>{note}</p>
          ))}
        </div>
      )}

      {(alerts.warnings.length > 0 || alerts.cautions.length > 0) && (
        <section className="flex flex-col gap-3" aria-label="Active warnings" data-testid="navatara-warnings">
          <h3 className="font-serif text-lg font-bold text-foreground">Active warnings</h3>
          {alerts.warnings.map((warning) => (
            <WarningCard key={`${warning.planetOrDasha}-${warning.taraIndex}`} warning={warning} />
          ))}
          {alerts.cautions.map((caution) => (
            <CautionCard key={`${caution.planetOrDasha}-${caution.taraIndex}`} caution={caution} />
          ))}
        </section>
      )}

      {alerts.warnings.length === 0 && (data.hasDasha || data.hasTransits) && (
        <p className="rounded-xl border border-success/40 bg-success/10 p-3 text-sm text-foreground/80" data-testid="navatara-no-warnings">
          No Vipat, Pratyak or Naidhana activation found for your Dasha lords or today&apos;s key transits.
        </p>
      )}

      {alerts.favorableHighlights.length > 0 && (
        <section className="flex flex-col gap-3" aria-label="Favorable windows" data-testid="navatara-highlights">
          <h3 className="font-serif text-lg font-bold text-foreground">Favorable windows</h3>
          <div className="grid gap-3 md:grid-cols-2">
            {alerts.favorableHighlights.map((highlight) => (
              <HighlightCard key={`${highlight.planetOrDasha}-${highlight.taraIndex}`} highlight={highlight} />
            ))}
          </div>
        </section>
      )}

      <section className="flex flex-col gap-3" aria-label="Navatara matrix">
        <h3 className="font-serif text-lg font-bold text-foreground">The 27-Nakshatra Navatara matrix</h3>
        <div className="overflow-x-auto rounded-xl border border-border print:overflow-visible">
          <table className="w-full min-w-[42rem] border-collapse text-left text-sm" data-testid="navatara-matrix">
            <thead>
              <tr className="bg-surface-muted text-xs uppercase tracking-wider text-foreground/70">
                <th scope="col" className="px-3 py-2">Tara</th>
                <th scope="col" className="px-3 py-2">Nature</th>
                {CYCLES.map((c) => (
                  <th key={c.cycle} scope="col" className="w-[22%] px-3 py-2">
                    Cycle {c.cycle} ({c.shortLabel})
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {matrix.map((row) => (
                <tr
                  key={row.taraIndex}
                  className="break-inside-avoid border-t border-border align-top"
                  data-testid={`navatara-row-${row.taraIndex}`}
                >
                  <th scope="row" className="px-3 py-2 font-semibold text-foreground">
                    {row.taraIndex}. {row.definition.name}
                    <span className="block text-xs font-normal text-foreground/60">
                      {row.definition.defaultLabel}
                    </span>
                  </th>
                  <td className="px-3 py-2">
                    <Badge variant={taraVariant(row.definition)}>{NATURE_LABELS[row.definition.type]}</Badge>
                  </td>
                  {row.cells.map((cell) => {
                    const active = cell.placements.length > 0;
                    return (
                      <td
                        key={cell.cycle}
                        className={`px-3 py-2 ${active ? "bg-primary/10" : ""}`}
                        data-testid={`navatara-cell-${row.taraIndex}-${cell.cycle}`}
                        data-active={active}
                      >
                        <span className="font-medium text-foreground">{cell.nakshatraName}</span>
                        <span className="block text-xs text-foreground/60">{cell.nakshatraLord}</span>
                        {active && (
                          <span className="mt-1 flex flex-col gap-1">
                            {cell.placements.map((placement) => (
                              <span
                                key={`${placement.kind}-${placement.label}`}
                                data-testid="navatara-chip"
                                title={placement.changeDateText}
                                className={`inline-flex flex-wrap items-center gap-1 rounded-full border border-primary bg-primary/20 px-2 py-0.5 text-xs font-semibold text-foreground ${
                                  print ? "" : "shadow-[0_0_8px_var(--primary)]"
                                }`}
                              >
                                <span>{chipLabel(placement)}</span>
                                {placement.timingBadge && (
                                  <span className="text-[10px] font-normal text-foreground/70">
                                    · {placement.timingBadge}
                                  </span>
                                )}
                              </span>
                            ))}
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {(data.hasDasha || (data.allTransitTimings && data.allTransitTimings.length > 0)) && (
        <section
          className="rounded-xl border border-border bg-surface p-4 flex flex-col gap-4"
          data-testid="navatara-nakshatra-timings"
          aria-label="Active Nakshatra Timings"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/50 pb-2">
            <div>
              <h3 className="font-serif text-lg font-bold text-foreground">
                Nakshatra Timings & Change Dates
              </h3>
              <p className="text-xs text-foreground/70">
                Duration windows and changeover dates for active Dasha and transiting planets (Gochar)
              </p>
            </div>
            <Badge variant="neutral">Active Nakshatra Windows</Badge>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {/* Dasha Nakshatra Timings */}
            {data.activeDasha && (
              <div className="flex flex-col gap-2 rounded-lg border border-border/60 bg-surface-muted/50 p-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-primary">
                  Vimshottari Dasha Nakshatra Periods
                </h4>
                <div className="flex flex-col gap-2 text-xs">
                  <div className="flex flex-col gap-0.5 rounded bg-surface p-2 border border-border/40">
                    <div className="flex items-center justify-between font-semibold text-foreground">
                      <span>Mahadasha: {data.activeDasha.mahadashaLord}</span>
                      <span className="text-primary font-mono">{data.activeDasha.mahadashaYearRange}</span>
                    </div>
                    <div className="text-[11px] text-foreground/70">
                      Activates nakshatras ruled by {data.activeDasha.mahadashaLord}:{" "}
                      <span className="font-medium text-foreground">
                        {nakshatraIdsForLord(data.activeDasha.mahadashaLord)
                          .map((id) => NAKSHATRAS[id - 1].name)
                          .join(", ")}
                      </span>
                    </div>
                    {data.activeDasha.mahadashaEndDate && (
                      <div className="text-[10px] text-foreground/50">
                        Remains active until {data.activeDasha.mahadashaEndDate}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col gap-0.5 rounded bg-surface p-2 border border-border/40">
                    <div className="flex items-center justify-between font-semibold text-foreground">
                      <span>Antardasha: {data.activeDasha.antardashaLord}</span>
                      <span className="text-primary font-mono">{data.activeDasha.antardashaDateRange}</span>
                    </div>
                    <div className="text-[11px] text-foreground/70">
                      Activates nakshatras ruled by {data.activeDasha.antardashaLord}:{" "}
                      <span className="font-medium text-foreground">
                        {nakshatraIdsForLord(data.activeDasha.antardashaLord)
                          .map((id) => NAKSHATRAS[id - 1].name)
                          .join(", ")}
                      </span>
                    </div>
                    {data.activeDasha.antardashaChangeDate && (
                      <div className="text-[10px] text-foreground/60 flex items-center gap-1 flex-wrap">
                        <span>Changes on {data.activeDasha.antardashaChangeDate}</span>
                        {data.activeDasha.antardashaRemainingText && (
                          <span className="font-semibold text-primary">
                            ({data.activeDasha.antardashaRemainingText})
                          </span>
                        )}
                        {data.activeDasha.nextAntardashaLord && (
                          <span>· then {data.activeDasha.nextAntardashaLord}</span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Transit Nakshatra Timings (Gochar) */}
            {data.allTransitTimings && data.allTransitTimings.length > 0 && (
              <div className="flex flex-col gap-2 rounded-lg border border-border/60 bg-surface-muted/50 p-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-accent-foreground">
                  Planetary Transit (Gochar) Nakshatra Timings
                </h4>
                <div className="flex flex-col gap-1.5 max-h-[220px] overflow-y-auto pr-1 text-xs">
                  {data.allTransitTimings.map((t) => {
                    const nak = NAKSHATRAS[t.nakshatraId - 1];
                    return (
                      <div
                        key={t.planet}
                        className="flex items-center justify-between rounded bg-surface p-2 border border-border/40"
                      >
                        <div className="flex flex-col">
                          <span className="font-semibold text-foreground">
                            {PLANET_GLYPHS[t.planet] ?? ""} {t.planet} in {nak.name}
                            {t.isRetrograde && (
                              <span className="ml-1 text-[10px] font-bold text-amber-500">(R)</span>
                            )}
                          </span>
                          <span className="text-[10px] text-foreground/60">
                            {t.dateRange}
                          </span>
                        </div>
                        <div className="flex flex-col items-end">
                          <span className="font-medium text-primary text-[11px]">
                            {t.durationRemainingText}
                          </span>
                          <span className="text-[10px] text-foreground/50">
                            until {t.exitDate}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      <section className="grid gap-4 md:grid-cols-2" aria-label="Recommendations" data-testid="navatara-recommendations">
        <div className="break-inside-avoid rounded-xl border border-success/40 bg-success/10 p-4">
          <h3 className="font-serif text-lg font-bold text-success">Go ahead</h3>
          {goAhead.length > 0 ? (
            <ul className="mt-2 list-disc pl-4 text-sm text-foreground/80">
              {goAhead.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-foreground/70">
              No benefic Tara is active for your Dasha or for Jupiter, Venus and the Moon right now.
            </p>
          )}
        </div>
        <div className="break-inside-avoid rounded-xl border border-danger/40 bg-danger/10 p-4">
          <h3 className="font-serif text-lg font-bold text-danger">Hold off</h3>
          {holdOff.length > 0 ? (
            <ul className="mt-2 list-disc pl-4 text-sm text-foreground/80">
              {holdOff.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-foreground/70">
              {hasActiveFindings
                ? "No inauspicious Tara is active."
                : "Nothing to hold off on based on the data available."}
            </p>
          )}
        </div>
      </section>

      <p className="text-xs leading-relaxed text-foreground/60">
        Navatara is traditional astrological guidance for reflection, not a substitute for professional medical,
        legal, or financial advice. Never delay urgent medical care because of a chart reading.
      </p>
    </div>
  );
}

export interface NavataraReportProps {
  chart: ChartData;
  /** Today's transit snapshot (`useTransitChart`); null until loaded or if it failed. */
  transitChart: ChartData | null;
  transitLoading?: boolean;
  transitError?: string | null;
  kundliName?: string;
}

/**
 * Navatara Chakra report for one kundli. All calculation lives in
 * `lib/navatara.ts`; this component only lays the result out.
 *
 * PDF export reuses the app's dependency-free print-to-PDF approach
 * (`window.print()` + print stylesheet in `app/globals.css`, see the
 * Export Dossier modal). The printable copy is portaled into `<body>` so no
 * dashboard ancestor can clip it, and `body.printing-navatara` hides
 * everything else from print layout while the dialog is open.
 */
export function NavataraReport({
  chart,
  transitChart,
  transitLoading = false,
  transitError = null,
  kundliName,
}: NavataraReportProps) {
  const data = useMemo(() => buildNavataraReportData(chart, transitChart), [chart, transitChart]);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  if (!data) {
    return (
      <p className="rounded-xl border border-border bg-surface p-4 text-sm text-foreground/70" data-testid="navatara-unavailable">
        The Navatara report needs the natal Moon&apos;s nakshatra, which is unavailable for this chart.
      </p>
    );
  }

  const transitStatus: BodyProps["transitStatus"] = data.hasTransits
    ? "ready"
    : transitLoading
      ? "loading"
      : transitError
        ? "error"
        : "missing";

  function handleExportPdf() {
    const cleanup = () => {
      document.body.classList.remove("printing-navatara");
      window.removeEventListener("afterprint", cleanup);
    };
    document.body.classList.add("printing-navatara");
    window.addEventListener("afterprint", cleanup);
    window.print();
  }

  return (
    <div className="flex flex-col gap-4" data-testid="navatara-report">
      <div className="flex justify-end print:hidden">
        <Button type="button" variant="outline" size="sm" onClick={handleExportPdf} data-testid="navatara-export-pdf">
          Export PDF
        </Button>
      </div>
      <NavataraReportBody data={data} kundliName={kundliName} transitStatus={transitStatus} />

      {mounted &&
        createPortal(
          <div className="print-dossier navatara-print-root hidden print:block" data-testid="navatara-print">
            <NavataraReportBody
              data={data}
              kundliName={kundliName}
              transitStatus={transitStatus}
              generatedOn={formatGenerated(new Date())}
              print
            />
          </div>,
          document.body,
        )}
    </div>
  );
}
