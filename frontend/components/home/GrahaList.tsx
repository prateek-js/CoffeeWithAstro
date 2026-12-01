"use client";

import type { JSX } from "react";

import type { GrahaRow } from "@/lib/live-sky";

/**
 * Mean-node note (spec item 6): the gate showed the backend uses the TRUE
 * lunar node while this engine uses the MEAN node, so Rahu/Ketu positions
 * can differ from Swiss Ephemeris by up to ~2 deg. The wording on those two
 * rows says so, kept subtle as a suffix.
 */
const MEAN_NODE_NOTE = "mean node";

export function GrahaList(props: { grahas: GrahaRow[] }): JSX.Element {
  const { grahas } = props;

  return (
    <div className="overflow-hidden rounded-2xl border border-border/70 bg-surface/60">
      <div className="hidden grid-cols-[auto_1fr_auto] gap-4 border-b border-border/60 px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-foreground/55 sm:grid sm:grid-cols-[auto_1fr_1fr_auto]">
        <span>Graha</span>
        <span>Rashi</span>
        <span>Nakshatra</span>
        <span className="text-right">Motion</span>
      </div>

      <ul className="divide-y divide-border/60">
        {grahas.map((graha) => (
          <li
            key={graha.name}
            data-testid="graha-row"
            data-graha={graha.name}
            className="grid grid-cols-[auto_1fr_auto] items-center gap-3 px-4 py-3 sm:grid-cols-[auto_1fr_1fr_auto] sm:gap-4"
          >
            <span className="flex min-w-[7.5rem] items-center gap-2.5">
              <span
                aria-hidden="true"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-base text-primary ring-1 ring-primary/25"
              >
                {graha.glyph}
              </span>
              <span className="text-sm font-semibold text-foreground">{graha.name}</span>
            </span>

            <span className="min-w-0 text-sm text-foreground/85">
              <span className="sm:hidden text-[11px] font-semibold uppercase tracking-wider text-foreground/45">
                Rashi:{" "}
              </span>
              {graha.signName}
            </span>

            <span className="hidden min-w-0 text-sm text-foreground/85 sm:block">
              {graha.nakshatraName} · Pada {graha.pada}
            </span>

            <span className="flex shrink-0 flex-col items-end gap-1">
              {graha.retrograde && (
                <span
                  data-testid="retrograde-badge"
                  title="Retrograde — moving backwards through the zodiac"
                  className="inline-flex items-center rounded-full border border-accent/50 bg-accent/10 px-2 py-0.5 text-xs font-semibold text-accent"
                >
                  ℞ Retrograde
                </span>
              )}
              {(graha.name === "Rahu" || graha.name === "Ketu") && (
                <span className="text-[11px] text-foreground/50">{MEAN_NODE_NOTE}</span>
              )}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
