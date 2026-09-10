"use client";

import { useCallback, useEffect, useState } from "react";

import { Button } from "@/components/ui/Button";
import { decryptChartPayload } from "@/lib/chart-crypto";
import { buildDossierMarkdown } from "@/lib/dossier";
import type { RawChartData } from "@/types/chart";
import { evaluateResultStorageKey, type StoredEvaluateResult } from "@/types/evaluate";

/**
 * Export Dossier modal (plan.md Task 36).
 *
 * A real, permanent, always-available feature — NOT admin-gated, unlike
 * Task 37's Fidelity Mode/Spec Inspector. On open, it fetches the kundli
 * record (`GET /api/kundli/[id]`) and chart data (`GET /api/chart/[id]`),
 * reads the most recent `POST /evaluate` result stashed in
 * `sessionStorage` by `RunRulesForm` (Task 16 — see `types/evaluate.ts`),
 * and hands all three to `lib/dossier.ts`'s pure `buildDossierMarkdown` to
 * assemble the document. No new backend endpoint is introduced: both
 * fetches reuse existing Next.js API routes that already enforce
 * ownership (403/404).
 *
 * Offers two export paths, both intentionally dependency-free per the
 * task's NFR #7 amendment: "Copy to clipboard" (`navigator.clipboard`) and
 * "Print / Save as PDF" (`window.print()` against a `.print-dossier`
 * layout — see `app/globals.css`'s print stylesheet block). No new
 * PDF-generation library is added.
 */

export interface ExportDossierModalProps {
  kundliId: string;
  isOpen: boolean;
  onClose: () => void;
}

interface KundliRecord {
  name: string;
  dateOfBirth: string;
  timeOfBirth: string;
  placeOfBirth: string;
}

type LoadState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; markdown: string };

export function ExportDossierModal({
  kundliId,
  isOpen,
  onClose,
}: ExportDossierModalProps) {
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [copyLabel, setCopyLabel] = useState("Copy to clipboard");

  const load = useCallback(async () => {
    setState({ status: "loading" });
    try {
      const [kundliResponse, chartResponse] = await Promise.all([
        fetch(`/api/kundli/${kundliId}`),
        fetch(`/api/chart/${kundliId}`),
      ]);

      if (!kundliResponse.ok || !chartResponse.ok) {
        const failed = !kundliResponse.ok ? kundliResponse : chartResponse;
        const message =
          failed.status === 401
            ? "Please sign in to export a dossier."
            : failed.status === 403
              ? "You do not have access to this kundli."
              : failed.status === 404
                ? "Kundli not found."
                : "Could not load the data needed for this dossier. Please try again.";
        setState({ status: "error", message });
        return;
      }

      const kundli = (await kundliResponse.json()) as KundliRecord;
      const chartBuf = await chartResponse.arrayBuffer();
      const chart = await decryptChartPayload<RawChartData>(chartBuf, kundliId);

      let evaluateResult: StoredEvaluateResult | null = null;
      try {
        const raw = window.sessionStorage.getItem(
          evaluateResultStorageKey(kundliId),
        );
        if (raw) {
          const parsed = JSON.parse(raw) as StoredEvaluateResult;
          if (parsed.kundliId === kundliId) {
            evaluateResult = parsed;
          }
        }
      } catch {
        evaluateResult = null;
      }

      const markdown = buildDossierMarkdown({
        kundli: {
          name: kundli.name,
          dateOfBirth: kundli.dateOfBirth,
          timeOfBirth: kundli.timeOfBirth,
          placeOfBirth: kundli.placeOfBirth,
        },
        chart,
        evaluateResult,
      });

      setState({ status: "ready", markdown });
    } catch {
      setState({
        status: "error",
        message: "Network error — please try again.",
      });
    }
  }, [kundliId]);

  useEffect(() => {
    if (isOpen) {
      setCopyLabel("Copy to clipboard");
      void load();
    }
  }, [isOpen, load]);

  if (!isOpen) {
    return null;
  }

  async function handleCopy() {
    if (state.status !== "ready") {
      return;
    }
    try {
      await navigator.clipboard.writeText(state.markdown);
      setCopyLabel("Copied!");
    } catch {
      setCopyLabel("Copy failed");
    } finally {
      setTimeout(() => setCopyLabel("Copy to clipboard"), 2000);
    }
  }

  function handlePrint() {
    window.print();
  }

  return (
    // NOTE: the overlay must NOT carry `print:hidden`. `display: none` on an
    // ancestor removes all descendants from the print layout entirely, so the
    // `@media print` visibility-toggle in `app/globals.css` could never
    // restore `.print-dossier` (print / Save-as-PDF would come out blank).
    // Instead, the modal chrome (backdrop, centering, card chrome, scroll
    // clipping) is neutralized with print: variants below and globals.css
    // repositions `.print-dossier` for the printed page.
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 print:static print:block print:overflow-visible print:bg-transparent print:p-0"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="export-dossier-modal-title"
        className="flex max-h-[85vh] w-full max-w-2xl flex-col gap-4 rounded-lg border border-border bg-surface p-6 text-foreground shadow-lg print:max-h-none print:w-auto print:max-w-none print:border-0 print:bg-transparent print:p-0 print:shadow-none"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 id="export-dossier-modal-title" className="text-lg font-semibold">
            Export Dossier
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="text-sm text-foreground/60"
          >
            Close
          </button>
        </div>

        {state.status === "loading" && (
          <p className="text-sm text-foreground/70">Assembling dossier…</p>
        )}

        {state.status === "error" && (
          <p className="text-sm text-danger">{state.message}</p>
        )}

        {state.status === "ready" && (
          <>
            <div className="flex-1 overflow-y-auto rounded-md border border-border bg-surface-muted p-4 print:overflow-visible print:rounded-none print:border-0 print:bg-transparent print:p-0">
              <pre className="print-dossier whitespace-pre-wrap text-sm">
                {state.markdown}
              </pre>
            </div>

            <div className="flex flex-wrap gap-3">
              <Button type="button" variant="primary" onClick={handleCopy}>
                {copyLabel}
              </Button>
              <Button type="button" variant="outline" onClick={handlePrint}>
                Print / Save as PDF
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
