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
  return (
    <div className="flex flex-col gap-4 rounded-lg border border-black/10 p-4 dark:border-white/15">
      <h2 className="text-lg font-semibold">Your reading</h2>

      {symbols.length > 0 ? (
        <ul data-testid="coffee-symbol-list" className="flex flex-col gap-3">
          {symbols.map((entry, index) => (
            <li
              key={`${entry.symbol}-${index}`}
              data-testid="coffee-symbol-item"
              className="rounded bg-surface-muted px-3 py-2"
            >
              <p className="font-medium">{entry.symbol}</p>
              <p className="text-sm text-foreground/80">{entry.meaning}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-foreground/60">
          No distinct symbols were detected in this cup.
        </p>
      )}

      <div>
        <h3 className="text-sm font-semibold uppercase tracking-wide text-foreground/60">
          Summary
        </h3>
        <p data-testid="coffee-reading-summary" className="mt-1 text-sm">
          {summary}
        </p>
      </div>
    </div>
  );
}
