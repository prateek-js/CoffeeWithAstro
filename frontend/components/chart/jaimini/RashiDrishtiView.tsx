import { useMemo, useState } from "react";

import { JaiminiSignChart } from "@/components/chart/jaimini/JaiminiSignChart";
import { GlassCard } from "@/components/ui/GlassCard";
import { bodiesBySign, jaiminiBodyLabel, karakaBadgeClass } from "@/lib/jaimini";
import { SIGN_NAMES, type ChartPlanet, type JaiminiData } from "@/types/chart";

export interface RashiDrishtiViewProps {
  jaimini: JaiminiData;
  planets: ChartPlanet[];
}

export function RashiDrishtiView({ jaimini, planets }: RashiDrishtiViewProps) {
  const [selectedSign, setSelectedSign] = useState<number>(
    jaimini.karakas[0]?.sign_index ?? jaimini.lagna_sign_index,
  );
  const [selectedBody, setSelectedBody] = useState<string | null>(jaimini.karakas[0]?.planet ?? null);

  const bodies = useMemo(() => bodiesBySign(jaimini), [jaimini]);
  const aspectedSigns = jaimini.rashi_drishti.sign_aspects[selectedSign] ?? [];
  const roleByPlanet = new Map(jaimini.karakas.map((karaka) => [karaka.planet, karaka]));

  function selectSign(sign: number) {
    setSelectedSign(sign);
    setSelectedBody(null);
  }

  function selectBody(name: string, sign: number) {
    setSelectedSign(sign);
    setSelectedBody(name);
  }

  const heading = selectedBody
    ? `${selectedBody} in ${SIGN_NAMES[selectedSign]}`
    : SIGN_NAMES[selectedSign];

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] items-start">
      <GlassCard
        className="flex flex-col items-center justify-center p-6 md:p-8 bg-background/40 lg:min-h-[620px]"
        contentClassName="w-full"
      >
        <div className="w-full max-w-[540px] mx-auto aspect-square flex items-center justify-center">
          <JaiminiSignChart
            planets={planets}
            lagnaSignIndex={jaimini.lagna_sign_index}
            karakamsaSignIndex={jaimini.karakamsa?.sign_index}
            selectedSign={selectedSign}
            aspectedSigns={new Set(aspectedSigns)}
            onSelectSign={selectSign}
          />
        </div>
      </GlassCard>

      <GlassCard
        className="flex flex-col gap-5 bg-surface/40 p-6 lg:min-h-[620px] max-h-[620px] overflow-y-auto"
        data-testid="rashi-drishti-panel"
      >
        <div className="border-b border-border/50 pb-4">
          <span className="text-xs font-bold uppercase tracking-widest text-primary">Rashi Drishti</span>
          <h3 className="mt-1 text-2xl font-serif font-medium" data-testid="rashi-drishti-heading">
            {heading}
          </h3>
          <p className="mt-1 text-sm text-foreground/70">
            Movable signs aspect fixed signs (not the adjacent one), fixed signs aspect movable signs
            (not the adjacent one), and dual signs aspect the other dual signs. Every planet in a sign
            shares that sign&apos;s aspects.
          </p>
        </div>

        <div>
          <p className="mb-2 text-xs uppercase tracking-wider text-foreground/50">Pick a planet</p>
          <div className="flex flex-wrap gap-1.5">
            {jaimini.rashi_drishti.planets.map((planet) => {
              const karaka = roleByPlanet.get(planet.name);
              const active = selectedBody === planet.name;
              return (
                <button
                  key={planet.name}
                  type="button"
                  onClick={() => selectBody(planet.name, planet.sign_index)}
                  aria-pressed={active}
                  data-testid={`drishti-planet-${planet.name}`}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                    active
                      ? "border-primary bg-primary text-white"
                      : "border-border/60 bg-surface/50 text-foreground/80 hover:border-primary/50"
                  }`}
                >
                  {planet.name}
                  {karaka && <span className="ml-1 opacity-80">· {karaka.abbr}</span>}
                </button>
              );
            })}
          </div>
        </div>

        <div className="border-t border-border/50 pt-4 text-sm">
          <p className="mb-2 text-xs uppercase tracking-wider text-foreground/50">
            Aspects cast from {SIGN_NAMES[selectedSign]}
          </p>
          <ul className="flex flex-col gap-2">
            {aspectedSigns.map((sign) => {
              const inSign = bodies.get(sign) ?? [];
              return (
                <li
                  key={sign}
                  className="flex items-start justify-between gap-3 rounded-lg border border-border/30 bg-surface/30 p-3"
                  data-testid={`drishti-target-${sign}`}
                >
                  <span className="font-serif font-medium text-foreground">{SIGN_NAMES[sign]}</span>
                  <span className="flex flex-wrap justify-end gap-1.5">
                    {inSign.length === 0 ? (
                      <span className="text-xs italic text-foreground/40">Empty</span>
                    ) : (
                      inSign.map((name) => {
                        const karaka = roleByPlanet.get(name);
                        return (
                          <span
                            key={name}
                            className={`rounded-md border px-2 py-0.5 text-xs ${
                              karaka
                                ? karakaBadgeClass(karaka.role)
                                : "border-border/50 bg-surface/50 text-foreground/80"
                            }`}
                          >
                            {jaiminiBodyLabel(name)}
                            {karaka && ` · ${karaka.abbr}`}
                          </span>
                        );
                      })
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="border-t border-border/50 pt-4 text-sm">
          <p className="mb-2 text-xs uppercase tracking-wider text-foreground/50">
            In {SIGN_NAMES[selectedSign]}
          </p>
          <p className="text-foreground/80">
            {(bodies.get(selectedSign) ?? []).join(", ") || "No planets"}
          </p>
        </div>
      </GlassCard>
    </div>
  );
}
