import { useState } from "react";

import { JaiminiSignChart } from "@/components/chart/jaimini/JaiminiSignChart";
import { GlassCard } from "@/components/ui/GlassCard";
import { jaiminiBodyLabel, karakaBadgeClass } from "@/lib/jaimini";
import type { ChartPlanet, JaiminiData } from "@/types/chart";

export interface JaiminiOverviewProps {
  jaimini: JaiminiData;
  planets: ChartPlanet[];
}

type ChartOrigin = "lagna" | "karakamsa";

export function JaiminiOverview({ jaimini, planets }: JaiminiOverviewProps) {
  const [origin, setOrigin] = useState<ChartOrigin>("lagna");
  const atmakaraka = jaimini.karakas[0];
  const { karakamsa } = jaimini;
  const fromKarakamsa = origin === "karakamsa" && karakamsa !== null;
  const originOptions: { id: ChartOrigin; label: string }[] = [
    { id: "lagna", label: "Lagna" },
    { id: "karakamsa", label: "Karakamsa Lagna" },
  ];

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] items-start">
      <GlassCard
        className="flex flex-col items-center justify-center p-6 md:p-8 bg-background/40 lg:min-h-[620px]"
        contentClassName="w-full"
      >
        {karakamsa && (
          <div className="flex w-full max-w-[540px] mx-auto flex-wrap items-center justify-between gap-2 pb-4">
            <div
              role="group"
              aria-label="Chart ascendant"
              className="inline-flex rounded-xl border border-border/80 bg-surface/60 p-0.5"
            >
              {originOptions.map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setOrigin(id)}
                  aria-pressed={origin === id}
                  data-testid={`jaimini-origin-${id}`}
                  className={`rounded-[10px] px-3 py-1 text-xs font-semibold transition-colors ${
                    origin === id
                      ? "bg-primary text-white"
                      : "text-foreground/70 hover:text-foreground"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {fromKarakamsa && (
              <span className="text-xs text-foreground/60" data-testid="jaimini-origin-note">
                Cast from {karakamsa.sign_name}
              </span>
            )}
          </div>
        )}
        <div className="w-full max-w-[540px] mx-auto aspect-square flex items-center justify-center">
          <JaiminiSignChart
            planets={planets}
            lagnaSignIndex={jaimini.lagna_sign_index}
            karakamsaSignIndex={karakamsa?.sign_index}
            originSignIndex={fromKarakamsa ? karakamsa.sign_index : undefined}
          />
        </div>
      </GlassCard>

      <GlassCard
        className="flex flex-col gap-6 bg-surface/40 p-6 lg:min-h-[620px] max-h-[620px] overflow-y-auto"
        data-testid="jaimini-summary"
      >
        <div className="border-b border-border/50 pb-4">
          <span className="text-xs font-bold uppercase tracking-widest text-primary">Jaimini</span>
          <h3 className="mt-1 text-2xl font-serif font-medium">Lagna {jaimini.lagna_sign_name}</h3>
          <p className="mt-1 text-sm text-foreground/70">
            Whole-sign, sign-based reading. Karakas are the movable significators.
          </p>
        </div>

        {atmakaraka && (
          <div className="text-sm" data-testid="jaimini-atmakaraka">
            <p className="mb-1 text-xs uppercase tracking-wider text-foreground/50">Atmakaraka (soul significator)</p>
            <p className="font-serif text-lg font-medium text-warning">{atmakaraka.planet}</p>
            <p className="text-foreground/70">
              {atmakaraka.sign_name} · {atmakaraka.degree_in_sign.toFixed(2)}°
            </p>
          </div>
        )}

        {karakamsa && (
          <div className="text-sm" data-testid="jaimini-karakamsa">
            <p className="mb-1 text-xs uppercase tracking-wider text-foreground/50">Karakamsa (marked KM)</p>
            <p className="font-serif text-lg font-medium text-foreground">{karakamsa.sign_name}</p>
            <p className="text-foreground/70">
              {karakamsa.planets.length === 0
                ? "No grahas in this Navamsa sign."
                : `Navamsa grahas: ${karakamsa.planets.map(jaiminiBodyLabel).join(", ")}`}
            </p>
          </div>
        )}

        <div className="border-t border-border/50 pt-4 text-sm">
          <p className="mb-3 text-xs uppercase tracking-wider text-foreground/50">Karakas</p>
          <ul className="flex flex-col gap-2">
            {jaimini.karakas.map((karaka) => (
              <li key={karaka.role} className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2">
                  <span
                    className={`inline-flex w-10 justify-center rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${karakaBadgeClass(karaka.role)}`}
                  >
                    {karaka.abbr}
                  </span>
                  <span className="text-foreground/80">{karaka.role}</span>
                </span>
                <span className="font-serif font-medium text-foreground">{karaka.planet}</span>
              </li>
            ))}
          </ul>
        </div>
      </GlassCard>
    </div>
  );
}
