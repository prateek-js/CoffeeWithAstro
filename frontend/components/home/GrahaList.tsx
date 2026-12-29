"use client";

import type { JSX } from "react";

import type { GrahaRow } from "@/lib/live-sky";

const MEAN_NODE_NOTE = "mean node";

export function GrahaList(props: {
  grahas: GrahaRow[];
  selectedName?: string | null;
  onSelect?: (name: string) => void;
}): JSX.Element {
  const { grahas, selectedName = null, onSelect } = props;

  return (
    <div className="overflow-hidden rounded-2xl border border-border/70 bg-surface/75">
      <div className="hidden grid-cols-[auto_1fr_auto] gap-4 border-b border-border/60 px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-foreground/55 sm:grid sm:grid-cols-[auto_1fr_1fr_auto]">
        <span>Planet (Graha)</span>
        <span>Sign (Rashi)</span>
        <span>Star (Nakshatra)</span>
        <span className="text-right">Motion</span>
      </div>

      <ul className="divide-y divide-border/60">
        {grahas.map((graha) => {
          const isSelected = selectedName === graha.name;
          return (
            <li
              key={graha.name}
              data-testid="graha-row"
              data-graha={graha.name}
              onClick={onSelect ? () => onSelect(graha.name) : undefined}
              className={`grid grid-cols-[auto_1fr_auto] items-center gap-3 px-4 py-2.5 transition-colors sm:grid-cols-[auto_1fr_1fr_auto] sm:gap-4 ${
                onSelect ? "cursor-pointer" : ""
              } ${
                isSelected
                  ? "bg-primary/12"
                  : "hover:bg-surface-muted/50"
              }`}
            >
              <span className="flex min-w-[7.2rem] items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-sm ring-1 transition-colors ${
                    isSelected
                      ? "bg-primary text-primary-foreground ring-primary"
                      : "bg-primary/12 text-primary ring-primary/25"
                  }`}
                >
                  {graha.glyph}
                </span>
                <span className="text-sm font-semibold text-foreground">{graha.name}</span>
              </span>

              <span className="min-w-0 text-sm text-foreground/85">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-foreground/45 sm:hidden">
                  Rashi:{" "}
                </span>
                {graha.signName}
              </span>

              <span className="hidden min-w-0 text-sm text-foreground/80 sm:block">
                {graha.nakshatraName} · Pada {graha.pada}
              </span>

              <span className="flex shrink-0 flex-col items-end gap-0.5">
                {graha.retrograde && (
                  <span
                    data-testid="retrograde-badge"
                    title="Retrograde — moving backwards through the zodiac"
                    className="inline-flex items-center rounded-md border border-accent/45 bg-accent/10 px-2 py-0.5 text-[11px] font-semibold text-accent"
                  >
                    ℞ Retrograde
                  </span>
                )}
                {(graha.name === "Rahu" || graha.name === "Ketu") && (
                  <span className="text-[11px] text-foreground/50">{MEAN_NODE_NOTE}</span>
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
