"use client";

import type { DreamResult } from "@/hooks/useDreamInterpret";

/**
 * Result rendering for the Dream Interpreter (TASK-010): the Yama badge
 * (with the night-window context), the main interpretation, the omen list,
 * and the remedy. The Yama card colour follows the classical weight of the
 * Yama — the midnight (4th) and pre-sunrise (8th) Yamas, the ones Swapna
 * Marga texts treat as most prophetic, get the accent treatment; daytime
 * dreams render the "outside the Yama system" state.
 */

export interface DreamOutputProps {
  result: DreamResult;
}

function yamaBadgeClass(yamaNumber: number): string {
  if (yamaNumber === 4 || yamaNumber === 8) {
    return "border-accent/50 bg-accent/10 text-accent";
  }
  return "border-border bg-surface-muted text-foreground";
}

export function DreamOutput({ result }: DreamOutputProps) {
  const { yama, interpretation, omens, remedy, kundli_enriched } = result;

  const nightStart = new Date(yama.night_start);
  const nightEnd = new Date(yama.night_end);
  const windowLabel = Number.isNaN(nightStart.getTime())
    ? ""
    : `Night ran ${nightStart.toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })} → ${nightEnd.toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })}`;

  return (
    <div
      data-testid="dream-output"
      className="flex flex-col gap-4"
      aria-live="polite"
    >
      <div
        className={`flex flex-col gap-1 rounded-xl border p-4 ${yamaBadgeClass(
          yama.yama_number
        )}`}
      >
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold">
            {yama.yama_number === 0
              ? "Daytime dream"
              : `Yama ${yama.yama_number} of 8`}
          </span>
          {kundli_enriched && (
            <span className="rounded-full border border-border px-2 py-0.5 text-xs text-foreground/70">
              natal-enriched
            </span>
          )}
        </div>
        <span className="text-sm">{yama.yama_name}</span>
        {windowLabel && (
          <span className="text-xs text-foreground/60">{windowLabel}</span>
        )}
      </div>

      <div className="rounded-xl border border-border bg-surface p-4">
        <h3 className="mb-2 text-sm font-semibold">Interpretation</h3>
        <p className="whitespace-pre-line text-sm leading-relaxed">
          {interpretation}
        </p>
      </div>

      {omens.length > 0 && (
        <div className="rounded-xl border border-border bg-surface p-4">
          <h3 className="mb-2 text-sm font-semibold">Omens</h3>
          <ul className="flex list-disc flex-col gap-1 pl-5 text-sm">
            {omens.map((omen, index) => (
              <li key={index}>{omen}</li>
            ))}
          </ul>
        </div>
      )}

      {remedy && (
        <div className="rounded-xl border border-border bg-surface p-4">
          <h3 className="mb-2 text-sm font-semibold">Gentle remedy</h3>
          <p className="text-sm">{remedy}</p>
        </div>
      )}
    </div>
  );
}
