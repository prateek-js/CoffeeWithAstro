import { useMemo, useState } from "react";

import { JaiminiSignChart } from "@/components/chart/jaimini/JaiminiSignChart";
import { GlassCard } from "@/components/ui/GlassCard";
import { bodiesBySign, jaiminiBodyLabel, karakaBadgeClass } from "@/lib/jaimini";
import { SIGN_NAMES, type ChartPlanet, type JaiminiData } from "@/types/chart";

export interface JaiminiOverviewProps {
  jaimini: JaiminiData;
  planets: ChartPlanet[];
}

type ChartOrigin = "lagna" | "karakamsa";

const ORIGIN_OPTIONS: { id: ChartOrigin; label: string }[] = [
  { id: "lagna", label: "Lagna" },
  { id: "karakamsa", label: "Karakamsa Lagna" },
];

/**
 * The Jaimini chart: one sign chart (cast from the Lagna or the Karakamsa) with
 * rashi drishti on top. Click a sign, or pick a planet, to highlight the signs
 * it aspects. Aspects are by sign, so they are the same in both orientations.
 */
export function JaiminiOverview({ jaimini, planets }: JaiminiOverviewProps) {
  const [origin, setOrigin] = useState<ChartOrigin>("lagna");
  const [selectedSign, setSelectedSign] = useState<number>(
    jaimini.karakas[0]?.sign_index ?? jaimini.lagna_sign_index,
  );
  const [selectedBody, setSelectedBody] = useState<string | null>(jaimini.karakas[0]?.planet ?? null);

  const atmakaraka = jaimini.karakas[0];
  const { karakamsa } = jaimini;
  const fromKarakamsa = origin === "karakamsa" && karakamsa !== null;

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
        {karakamsa && (
          <div className="flex w-full max-w-[540px] mx-auto flex-wrap items-center justify-between gap-2 pb-4">
            <div
              role="group"
              aria-label="Chart ascendant"
              className="inline-flex rounded-xl border border-border/80 bg-surface/60 p-0.5"
            >
              {ORIGIN_OPTIONS.map(({ id, label }) => (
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
            selectedSign={selectedSign}
            aspectedSigns={new Set(aspectedSigns)}
            onSelectSign={selectSign}
          />
        </div>
      </GlassCard>

      <GlassCard
        className="flex flex-col gap-5 bg-surface/40 p-6 lg:min-h-[620px] max-h-[620px] overflow-y-auto"
        data-testid="jaimini-summary"
      >
        <div className="border-b border-border/50 pb-4">
          <span className="text-xs font-bold uppercase tracking-widest text-primary">Jaimini</span>
          <h3 className="mt-1 text-2xl font-serif font-medium">Lagna {jaimini.lagna_sign_name}</h3>
          <p className="mt-1 text-sm text-foreground/70">
            Whole-sign, sign-based reading. Karakas are the movable significators.
          </p>
        </div>

        {(atmakaraka || karakamsa) && (
          <div className="grid gap-4 sm:grid-cols-2">
            {atmakaraka && (
              <div className="text-sm" data-testid="jaimini-atmakaraka">
                <p className="mb-1 text-xs uppercase tracking-wider text-foreground/50">Atmakaraka (soul)</p>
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
          </div>
        )}

        <div className="flex flex-col gap-4 border-t border-border/50 pt-4" data-testid="rashi-drishti-panel">
          <div>
            <span className="text-xs font-bold uppercase tracking-widest text-primary">Rashi Drishti</span>
            <h4 className="mt-1 text-xl font-serif font-medium" data-testid="rashi-drishti-heading">
              {heading}
            </h4>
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

          <div className="text-sm">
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

          <div className="text-sm">
            <p className="mb-1 text-xs uppercase tracking-wider text-foreground/50">
              In {SIGN_NAMES[selectedSign]}
            </p>
            <p className="text-foreground/80">
              {(bodies.get(selectedSign) ?? []).join(", ") || "No planets"}
            </p>
          </div>
        </div>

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
