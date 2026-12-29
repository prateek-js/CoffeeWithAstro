"use client";

import { useMemo, type JSX } from "react";

import type { AakashGraha, AakashSkySnapshot } from "@/lib/aakash-sky";

export interface NakshatraPattiProps {
  sky: AakashSkySnapshot;
  selectedPlanet: string;
  onSelectPlanet: (name: string) => void;
}

interface PlacedRibbonBody {
  body: AakashGraha;
  pct: number;
  lane: 0 | 1;
}

/**
 * Staggers closely placed planets into 2 vertical lanes along the 360° ribbon
 * so labels stay clean and clickable without overlapping.
 */
function placeBodiesOnRibbon(bodies: AakashGraha[]): PlacedRibbonBody[] {
  const sorted = [...bodies].sort((a, b) => a.longitude - b.longitude);
  const placed: PlacedRibbonBody[] = [];

  for (const body of sorted) {
    const pct = (body.longitude / 360) * 100;
    const prev = placed.at(-1);
    let lane: 0 | 1 = 0;
    if (prev && Math.abs(pct - prev.pct) < 5.5 && prev.lane === 0) {
      lane = 1;
    }
    placed.push({ body, pct, lane });
  }

  return placed;
}

export function NakshatraPatti({
  sky,
  selectedPlanet,
  onSelectPlanet,
}: NakshatraPattiProps): JSX.Element {
  const placedBodies = useMemo(() => placeBodiesOnRibbon(sky.bodies), [sky.bodies]);
  const lagnaPct = (sky.lagna.siderealLon / 360) * 100;

  return (
    <div
      data-testid="nakshatra-patti"
      className="rounded-2xl border border-border/75 bg-surface/75 p-4 backdrop-blur-sm sm:p-5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
            Nakshatra Patti · 360° Golden Path
          </p>
          <p className="mt-1 text-xs leading-relaxed text-foreground/70">
            The same sky path laid flat from Aries to Pisces. The brighter golden stretch marks the
            half currently above {sky.city.name}&apos;s horizon, and the glowing star marks the Moon&apos;s
            nakshatra.
          </p>
        </div>
        <span className="text-xs font-medium tabular-nums text-foreground/65">
          Rising Lagna: {sky.lagna.signSymbol} {sky.lagna.signName} (
          {Math.floor(sky.lagna.degreeInSign)}°)
        </span>
      </div>

      {/* Horizontal ribbon — fits full desktop width, scrolls cleanly on narrow phones */}
      <div className="mt-4 overflow-x-auto pb-2">
        <div className="min-w-[820px] rounded-xl border border-border/70 bg-background/70">
          {/* Top Band: 12 Rashis (30° each) */}
          <div className="grid grid-cols-12 border-b border-border/60">
            {sky.rashis.map((rashi) => {
              const isLagnaSign = rashi.index === sky.lagna.signIndex;
              return (
                <div
                  key={rashi.index}
                  className={`flex items-center justify-center gap-1 border-r border-border/45 px-1 py-2 text-[11px] last:border-r-0 ${
                    isLagnaSign
                      ? "bg-primary/12 font-semibold text-primary"
                      : "text-foreground/70"
                  }`}
                >
                  <span aria-hidden="true">{rashi.symbol}</span>
                  <span className="truncate">{rashi.name}</span>
                </div>
              );
            })}
          </div>

          {/* Middle Golden Track: Above-horizon stretch + All 9 Planets + Rising Lagna */}
          <div className="relative h-24 overflow-hidden bg-surface/40">
            {/* Highlighted nakshatra-resolution above-horizon illumination */}
            <div className="absolute inset-0 flex" aria-hidden="true">
              {sky.nakshatras.map((nak) => (
                <div
                  key={nak.index}
                  className="h-full flex-1 transition-colors"
                  style={{
                    backgroundColor: nak.aboveHorizon
                      ? "rgba(245, 158, 11, 0.14)"
                      : "transparent",
                  }}
                />
              ))}
            </div>

            {/* Golden centerline */}
            <div
              aria-hidden="true"
              className="absolute inset-x-0 top-1/2 h-[2px] -translate-y-1/2 bg-gradient-to-r from-primary/35 via-primary/70 to-primary/35"
            />

            {/* Eastern horizon (Lagna) vertical marker */}
            <div
              aria-hidden="true"
              style={{ left: `${lagnaPct}%` }}
              className="pointer-events-none absolute inset-y-0 z-10 w-[1.5px] bg-primary"
            >
              <span className="absolute -translate-x-1/2 top-1 whitespace-nowrap rounded bg-primary px-1 py-0.5 text-[9px] font-semibold text-primary-foreground">
                E · Lagna
              </span>
            </div>

            {/* Planet markers */}
            {placedBodies.map(({ body, pct, lane }) => {
              const isSelected = body.name === selectedPlanet;
              const topClass = lane === 0 ? "top-[32%]" : "top-[72%]";

              return (
                <button
                  key={body.name}
                  type="button"
                  onClick={() => onSelectPlanet(body.name)}
                  aria-pressed={isSelected}
                  style={{ left: `${pct}%` }}
                  className={`absolute ${topClass} z-20 inline-flex -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-semibold whitespace-nowrap transition-transform hover:scale-105 ${
                    isSelected
                      ? "border-primary bg-primary text-primary-foreground shadow-sm"
                      : body.aboveHorizon
                        ? "border-border bg-background/95 text-foreground shadow-xs"
                        : "border-border/60 bg-background/65 text-foreground/65"
                  }`}
                  title={`${body.name} in ${body.signName} · ${body.nakshatraName} Pada ${body.pada}`}
                >
                  <span
                    aria-hidden="true"
                    className="inline-block h-2 w-2 rounded-full"
                    style={{ backgroundColor: isSelected ? "currentColor" : body.color }}
                  />
                  <span>{body.shortLabel}</span>
                </button>
              );
            })}
          </div>

          {/* Bottom Band: 27 Nakshatras */}
          <div className="grid border-t border-border/60" style={{ gridTemplateColumns: "repeat(27, minmax(0, 1fr))" }}>
            {sky.nakshatras.map((nak) => (
              <div
                key={nak.index}
                title={`${nak.index + 1}. ${nak.name} (${nak.lord}) · ${nak.aboveHorizon ? "Above horizon" : "Below horizon"}`}
                className={`flex flex-col items-center justify-center border-r border-border/35 px-0.5 py-2 text-center last:border-r-0 ${
                  nak.isMoonNakshatra
                    ? "bg-primary/20 font-semibold text-primary"
                    : nak.aboveHorizon
                      ? "bg-primary/5 text-foreground/80"
                      : "text-foreground/45"
                }`}
              >
                <span className="text-[9px] leading-none tabular-nums">
                  {nak.isMoonNakshatra ? "★" : nak.index + 1}
                </span>
                <span className="mt-1 max-w-full truncate text-[8.5px] leading-tight">
                  {nak.name.slice(0, 4)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Quiet unboxed legend row */}
      <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-foreground/60">
        <span>★ Moon&apos;s nakshatra: {sky.moon.nakshatraName} (Pada {sky.moon.pada})</span>
        <span aria-hidden="true">·</span>
        <span>Shaded band = above {sky.city.name}&apos;s horizon right now</span>
        <span aria-hidden="true">·</span>
        <span>Tap any planet to inspect</span>
      </div>
    </div>
  );
}
