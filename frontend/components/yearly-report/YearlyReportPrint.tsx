"use client";

import { createPortal } from "react-dom";
import { useEffect, useState } from "react";

import type { YearlyReportResult } from "@/lib/yearly-report";
import { formatWhen, framingLabel, reportFileName } from "@/lib/yearly-report";
import { HighlightCards } from "./HighlightCards";
import { LensSection } from "./LensSection";
import { SynthesisSection } from "./SynthesisSection";

/**
 * The printable copy of the Yearly Report (plan YR-13).
 *
 * PDF export reuses the app's dependency-free print-to-PDF approach
 * (`window.print()` + print stylesheet in `app/globals.css`, see the
 * Navatara report and the Export Dossier modal). The printable copy is
 * portaled into `<body>` so no dashboard ancestor can clip it, and
 * `body.printing-yearly-report` hides everything else from print layout
 * while the dialog is open. `document.title` is swapped during print so
 * the browser's Save-as-PDF gets a sensible filename, then restored.
 */

const TAG_LABELS: Record<string, string> = {
  strong: "Strong",
  moderate: "Moderate",
  watchful: "Watchful",
};

function formatGenerated(now: Date): string {
  return now.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}

export interface YearlyReportPrintProps {
  result: YearlyReportResult | null;
  kundliName: string;
  /** Disabled until a report exists for the selected year. */
  disabled?: boolean;
}

export function YearlyReportPrint({ result, kundliName, disabled = false }: YearlyReportPrintProps) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  function handleDownload() {
    if (!result) {
      return;
    }
    const originalTitle = document.title;
    document.title = reportFileName(kundliName, result.year);
    const cleanup = () => {
      document.body.classList.remove("printing-yearly-report");
      document.title = originalTitle;
      window.removeEventListener("afterprint", cleanup);
    };
    document.body.classList.add("printing-yearly-report");
    window.addEventListener("afterprint", cleanup);
    window.print();
  }

  return (
    <>
      <button
        type="button"
        onClick={handleDownload}
        disabled={disabled || !result}
        className="rounded-lg border border-border px-3 py-1.5 text-sm font-medium transition-colors hover:bg-foreground/5 disabled:opacity-50 print:hidden"
        data-testid="yearly-report-download"
      >
        Download PDF
      </button>

      {mounted && result && (
        createPortal(
          <div
            className="print-dossier yearly-print-root hidden print:block"
            data-testid="yearly-report-print-root"
          >
            {/* Cover block */}
            <header className="mb-6 break-inside-avoid">
              <p className="text-xs uppercase tracking-widest text-foreground/60">
                CoffeeWithAstro — Yearly Report
              </p>
              <h1 className="font-serif text-2xl font-semibold">
                {kundliName} — {result.year}
              </h1>
              <p className="mt-1 text-sm text-foreground/80">
                {framingLabel(result.framing)} · Generated on {formatGenerated(new Date())}
              </p>
              <p className="mt-1 text-sm text-foreground/80">
                Moon sign (Rashi): {result.identity.rashi} · Birth star (Nakshatra):{" "}
                {result.identity.nakshatra} (pada {result.identity.pada}) · Ascendant (Lagna):{" "}
                {result.identity.lagna} · Soul planet (Atmakaraka):{" "}
                {result.identity.atmakaraka_planet} in {result.identity.atmakaraka_sign}
              </p>
            </header>

            {/* Year at a Glance */}
            <section className="mb-6">
              <h2 className="font-serif text-lg font-semibold">Year at a Glance</h2>
              <div className="mt-2 grid grid-cols-2 gap-3">
                {result.highlights.map((card) => (
                  <div key={card.id} className="break-inside-avoid rounded-lg border border-border p-3">
                    <p className="text-xs text-foreground/60">
                      {TAG_LABELS[card.tag] ?? card.tag} · {formatWhen(card.when)}
                    </p>
                    <p className="mt-1 text-sm font-semibold">{card.title}</p>
                    <p className="mt-1 text-xs text-foreground/80">{card.body ?? card.driver}</p>
                  </div>
                ))}
              </div>
            </section>

            {/* Each lens starts a new page. */}
            <section className="break-before-page">
              <LensSection
                title="The Parashari lens"
                subtitle="Dasha chapters, slow transits and Saturn's pressure"
                parashari={result.parashari}
              />
            </section>
            <section className="break-before-page">
              <LensSection
                title="The Jaimini lens"
                subtitle="Sign periods and contacts on your life points"
                jaimini={result.jaimini}
              />
            </section>

            <section className="break-before-page">
              <SynthesisSection body={result.synthesis?.body ?? null} />
            </section>

            <footer className="mt-8 border-t border-border pt-3 text-xs text-foreground/60">
              Guidance and tendencies, not fate. This report is not medical, legal, or financial
              advice.
            </footer>
          </div>,
          document.body,
        )
      )}
    </>
  );
}
