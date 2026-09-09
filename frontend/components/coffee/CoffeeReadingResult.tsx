"use client";

import { CoffeeSymbol } from "@/hooks/useCoffeeReading";

/**
 * Structured result display for the Coffee Cup Reader (plan.md Task 35):
 * the detected symbol list and the overall summary. Purely presentational —
 * the degradation marker the backend may prefix on the summary is rendered
 * as-is so degradation stays visible to the caller.
 */

export interface CoffeeReadingResultProps {
  symbols: CoffeeSymbol[];
  summary: string;
}

export function CoffeeReadingResult({
  symbols,
  summary,
}: CoffeeReadingResultProps) {
  const zones: ("Rim" | "Body" | "Base")[] = ["Rim", "Body", "Base"];
  const zoneLabels = {
    Rim: "Rim Zone (Near Future & External Influences)",
    Body: "Body Zone (Present Actions & Active Transitions)",
    Base: "Base Zone (Distant Future & Root Foundations)",
  };

  return (
    <div className="flex flex-col gap-6 rounded-lg border border-black/10 p-4 dark:border-white/15 bg-surface">
      <h2 className="text-lg font-semibold">Your reading</h2>

      {symbols.length > 0 ? (
        <div className="flex flex-col gap-5" data-testid="coffee-symbol-list">
          {zones.map((zone) => {
            const zoneSymbols = symbols.filter((s) => (s.zone || "Body") === zone);
            if (zoneSymbols.length === 0) return null;

            return (
              <div key={zone} className="flex flex-col gap-2">
                <h4 className="text-xs uppercase font-semibold tracking-wider text-accent">
                  {zoneLabels[zone]}
                </h4>
                <ul className="flex flex-col gap-2">
                  {zoneSymbols.map((entry, index) => (
                    <li
                      key={`${entry.symbol}-${index}`}
                      data-testid="coffee-symbol-item"
                      className="rounded bg-surface-muted px-3 py-2 border border-border/40"
                    >
                      <p className="font-medium text-sm text-foreground">{entry.symbol}</p>
                      <p className="text-xs text-foreground/80 mt-0.5">{entry.meaning}</p>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="text-sm text-foreground/60">
          No distinct symbols were detected in this cup.
        </p>
      )}

      <div className="border-t border-border pt-4">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-foreground/60">
          Summary
        </h3>
        <p data-testid="coffee-reading-summary" className="mt-1 text-sm text-foreground/80 leading-relaxed">
          {summary}
        </p>
      </div>
    </div>
  );
}
