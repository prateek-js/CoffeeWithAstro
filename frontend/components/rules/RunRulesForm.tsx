"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { evaluateResultStorageKey, type EvaluateResults, type StoredEvaluateResult } from "@/types/evaluate";

/**
 * Divisional chart (varga) options for the selector — mirrors
 * `backend/app/astro/constants.py`'s `VARGA_DIVISORS` exactly (the set of
 * names `apply_divisional_chart`/`POST /evaluate` actually accept).
 * Deliberately NOT a literal "D1 through D60" sequential range — several
 * divisors in that range (e.g. D5, D6, D8) are not supported by the
 * backend and would produce a validation error.
 */
const DIVISIONAL_CHARTS: { value: string; label: string }[] = [
  { value: "D1", label: "D1 — Rashi (Birth Chart)" },
  { value: "D2", label: "D2 — Hora" },
  { value: "D3", label: "D3 — Drekkana" },
  { value: "D4", label: "D4 — Chaturthamsa" },
  { value: "D7", label: "D7 — Saptamsa" },
  { value: "D9", label: "D9 — Navamsa" },
  { value: "D10", label: "D10 — Dashamsa" },
  { value: "D12", label: "D12 — Dwadashamsa" },
  { value: "D16", label: "D16 — Shodashamsa" },
  { value: "D20", label: "D20 — Vimshamsa" },
  { value: "D24", label: "D24 — Chaturvimshamsa" },
  { value: "D30", label: "D30 — Trimshamsa" },
  { value: "D40", label: "D40 — Khavedamsa" },
  { value: "D45", label: "D45 — Akshavedamsa" },
  { value: "D60", label: "D60 — Shashtiamsa" },
];

export interface RunRulesFormProps {
  kundliId: string;
}

/**
 * "Run Rules" form: lets the caller pick a divisional chart and submit
 * `POST /api/evaluate` for the given kundli. On success, the response is
 * stashed in `sessionStorage` (see `types/evaluate.ts`'s docstring for why)
 * and the caller is navigated to the results page for this kundli.
 */
export function RunRulesForm({ kundliId }: RunRulesFormProps) {
  const router = useRouter();
  const [divisionalChart, setDivisionalChart] = useState("D1");
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleRun() {
    setError(null);
    setIsRunning(true);

    try {
      const response = await fetch("/api/evaluate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kundli_id: kundliId, divisional_chart: divisionalChart }),
      });

      if (!response.ok) {
        setError(
          response.status === 403
            ? "You do not have access to this kundli."
            : response.status === 404
              ? "Kundli not found."
              : "Failed to run rules. Please try again.",
        );
        setIsRunning(false);
        return;
      }

      const results = (await response.json()) as EvaluateResults;
      const stored: StoredEvaluateResult = {
        kundliId,
        divisionalChart,
        generatedAt: new Date().toISOString(),
        results,
      };
      window.sessionStorage.setItem(evaluateResultStorageKey(kundliId), JSON.stringify(stored));

      router.push(`/dashboard/kundlis/${kundliId}/results`);
    } catch {
      setError("Failed to run rules. Please try again.");
      setIsRunning(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <label htmlFor="divisional-chart" className="text-sm font-medium">
          Divisional chart
        </label>
        <select
          id="divisional-chart"
          value={divisionalChart}
          onChange={(event) => setDivisionalChart(event.target.value)}
          className="w-fit rounded border border-black/10 bg-transparent px-3 py-2 text-sm dark:border-white/15"
        >
          {DIVISIONAL_CHARTS.map((chart) => (
            <option key={chart.value} value={chart.value}>
              {chart.label}
            </option>
          ))}
        </select>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <button
        type="button"
        onClick={handleRun}
        disabled={isRunning}
        className="w-fit rounded bg-foreground px-4 py-2 text-sm font-medium text-background disabled:opacity-50"
      >
        {isRunning ? "Running…" : "Run rules"}
      </button>
    </div>
  );
}
