"use client";

import { useState } from "react";

import { DashaTimeline } from "@/components/chart/DashaTimeline";
import { KPTable } from "@/components/chart/KPTable";
import { NorthIndianChart } from "@/components/chart/NorthIndianChart";
import { PlanetTable } from "@/components/chart/PlanetTable";
import { SouthIndianChart } from "@/components/chart/SouthIndianChart";
import { ThreeDChartViewer } from "@/components/chart/ThreeDChartViewer";
import { buttonVariants } from "@/components/ui/Button";
import { CosmicBrewLoader } from "@/components/ui/CosmicBrewLoader";
import { GlassCard } from "@/components/ui/GlassCard";
import { useChart } from "@/hooks/useChart";
import { aspectSourceHouseNatures, planetsAspectingHouse } from "@/lib/drishti";
import {
  DIVISIONAL_CHART_NAMES,
  divisionalChartPlanets,
  type HouseSystem,
} from "@/types/chart";

type ChartView = "north" | "south" | "divisional" | "dasha" | "kp" | "threeD";

const CHART_VIEWS: { id: ChartView; label: string }[] = [
  { id: "north", label: "North Indian" },
  { id: "south", label: "South Indian" },
  { id: "divisional", label: "Divisional" },
  { id: "dasha", label: "Dasha" },
  { id: "kp", label: "KP" },
  { id: "threeD", label: "3D Celestial" },
];

const HOUSE_KARAKAS: Record<number, { title: string; karaka: string; significations: string }> = {
  1: { title: "House of Self (Tanu Bhava)", karaka: "Sun", significations: "Physical body, appearance, health, personality, life path, and general disposition." },
  2: { title: "House of Wealth (Dhana Bhava)", karaka: "Jupiter", significations: "Personal wealth, family, speech, liquid assets, food, throat, and right eye." },
  3: { title: "House of Courage (Sahaja Bhava)", karaka: "Mars", significations: "Siblings, courage, short journeys, writing, communication, hands, and self-effort." },
  4: { title: "House of Comforts (Bandhu Bhava)", karaka: "Moon", significations: "Mother, home, emotional security, vehicles, lands, domestic happiness, and chest." },
  5: { title: "House of Intellect (Putra Bhava)", karaka: "Jupiter", significations: "Intelligence, children, romance, past-life merits (purvapunya), creativity, and speculation." },
  6: { title: "House of Obstacles (Ari Bhava)", karaka: "Mars & Saturn", significations: "Debt, diseases, enemies, daily service, obstacles, litigation, and maternal uncles." },
  7: { title: "House of Partnerships (Yuvati Bhava)", karaka: "Venus", significations: "Marriage, spouse, business partnerships, contract agreements, public relations, and legal unions." },
  8: { title: "House of Transformation (Randhra Bhava)", karaka: "Saturn", significations: "Longevity, secrets, inheritance, sudden transformations, occult, mysteries, and joint assets." },
  9: { title: "House of Fortune (Dharma Bhava)", karaka: "Jupiter", significations: "Dharma, father, religion, higher education, teachers, long-distance journeys, and luck." },
  10: { title: "House of Career (Karma Bhava)", karaka: "Sun & Mercury", significations: "Profession, public status, fame, achievements, authority, career path, and knee joint." },
  11: { title: "House of Gains (Labha Bhava)", karaka: "Jupiter", significations: "Gains, elder siblings, income, friends, professional networks, and fulfillment of desires." },
  12: { title: "House of Liberation (Vyaya Bhava)", karaka: "Saturn", significations: "Moksha, expenses, losses, isolation, subconscious mind, foreign travels, and sleep." },
};

export interface ChartTabsProps {
  kundliId: string;
}

export function ChartTabs({ kundliId }: ChartTabsProps) {
  const { chart, loading, error, houseSystem, setHouseSystem } =
    useChart(kundliId);
  const [activeView, setActiveView] = useState<ChartView>("north");
  const [selectedHouse, setSelectedHouse] = useState<number | null>(null);
  const [divisionalChart, setDivisionalChart] = useState("D9");

  const houseAspects =
    chart && selectedHouse !== null
      ? planetsAspectingHouse(
          chart.planets.filter((p) => p.name !== "Ascendant"),
          selectedHouse,
        )
      : [];
  const aspectedHouses = aspectSourceHouseNatures(houseAspects);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-4 border-b border-border pb-4">
        <div className="flex gap-2 overflow-x-auto pb-1" role="tablist">
          {CHART_VIEWS.map((view) => (
            <button
              key={view.id}
              type="button"
              role="tab"
              aria-selected={activeView === view.id}
              onClick={() => setActiveView(view.id)}
              className={buttonVariants({
                variant: activeView === view.id ? "primary" : "outline",
                size: "sm",
              })}
              data-testid={`chart-tab-${view.id}`}
            >
              {view.label}
            </button>
          ))}
        </div>

        <label className="flex items-center gap-2 text-sm text-foreground/70">
          House system
          <select
            value={houseSystem}
            onChange={(event) =>
              setHouseSystem(event.target.value as HouseSystem)
            }
            className="rounded-lg border border-border bg-surface/50 px-3 py-1.5 font-medium text-foreground outline-none backdrop-blur-sm transition-colors focus:border-primary"
            data-testid="house-system-select"
          >
            <option value="P">Placidus</option>
            <option value="W">Whole Sign</option>
          </select>
        </label>
      </div>

      {loading && (
        <GlassCard className="p-8 my-4 flex items-center justify-center">
          <CosmicBrewLoader
            title="Brewing Celestial Birth Chart..."
            subtitle="Calculating sidereal longitudes, house cusps & vimshottari dashas"
          />
        </GlassCard>
      )}
      
      {error && (
        <GlassCard className="border-danger/20 bg-danger/5">
          <p className="text-sm text-danger">{error}</p>
        </GlassCard>
      )}

      {chart && !loading && !error && (
        <div className="flex flex-col gap-8">
          {(activeView === "north" || activeView === "south") && (
            <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr] items-start">
              <GlassCard className="flex items-center justify-center p-8 bg-background/40 h-[520px] max-h-[520px]">
                <div className="w-full max-w-[420px] aspect-square">
                  {activeView === "north" && (
                    <NorthIndianChart
                      planets={chart.planets}
                      onSelectHouse={setSelectedHouse}
                      selectedHouse={selectedHouse}
                      aspectedHouses={aspectedHouses}
                    />
                  )}
                  {activeView === "south" && (
                    <SouthIndianChart
                      planets={chart.planets}
                      onSelectHouse={setSelectedHouse}
                      selectedHouse={selectedHouse}
                      aspectedHouses={aspectedHouses}
                    />
                  )}
                </div>
              </GlassCard>

              {/* House Inspector Panel */}
              {selectedHouse !== null ? (
                <GlassCard className="flex flex-col gap-6 bg-surface/40 backdrop-blur-xl border-accent/30 shadow-[0_0_40px_rgba(245,158,11,0.05)] h-[520px] max-h-[520px] overflow-y-auto">
                  <div className="flex justify-between items-start border-b border-border/50 pb-4">
                    <div>
                      <span className="text-xs uppercase tracking-widest text-primary font-bold">
                        Bhava Inspector
                      </span>
                      <h3 className="text-2xl font-serif font-medium mt-1">
                        House {selectedHouse}
                      </h3>
                      <p className="text-sm text-foreground/70 mt-1">{HOUSE_KARAKAS[selectedHouse].title}</p>
                    </div>
                    <button 
                      type="button" 
                      onClick={() => setSelectedHouse(null)}
                      className="text-xs font-medium uppercase tracking-wider text-foreground/50 hover:text-foreground transition-colors px-2 py-1 rounded bg-surface-muted"
                    >
                      Close
                    </button>
                  </div>

                  <div className="text-sm">
                    <p className="text-xs uppercase tracking-wider text-foreground/50 mb-1">Primary Karaka (Significator)</p>
                    <p className="text-base text-accent font-serif font-medium">{HOUSE_KARAKAS[selectedHouse].karaka}</p>
                  </div>

                  <div className="text-sm">
                    <p className="text-xs uppercase tracking-wider text-foreground/50 mb-1">Significations</p>
                    <p className="text-foreground/80 leading-relaxed">{HOUSE_KARAKAS[selectedHouse].significations}</p>
                  </div>

                  <div className="text-sm border-t border-border/50 pt-4">
                    <p className="text-xs uppercase tracking-wider text-foreground/50 mb-3">Occupying Planets</p>
                    {(() => {
                      const occupants = chart.planets.filter((p) => p.house_number === selectedHouse);
                      if (occupants.length === 0) {
                        return <p className="text-foreground/40 italic text-sm">No planets occupy this house.</p>;
                      }
                      return (
                        <div className="flex flex-col gap-3">
                          {occupants.map((p) => (
                            <div key={p.name} className="flex justify-between items-center bg-surface/30 p-3 rounded-lg border border-border/30">
                              <div className="flex flex-col">
                                <span className="font-serif font-medium text-base text-primary">{p.name}</span>
                                <span className="text-xs text-foreground/60">
                                  {p.sign_name} ({p.degree_in_sign.toFixed(2)}°)
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                {p.chara_karaka && (
                                  <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                                    p.chara_karaka === 'Atmakaraka'
                                      ? 'bg-warning/20 text-warning border-warning/30'
                                      : 'bg-accent/20 text-accent border-accent/30'
                                  }`}>
                                    {p.chara_karaka === 'Atmakaraka' ? 'AK' : 'AmK'}
                                  </span>
                                )}
                                {p.dignity && p.dignity !== "neutral" && (
                                  <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                                    p.dignity === 'exalted' ? 'bg-success/20 text-success border-success/30' :
                                    p.dignity === 'debilitated' ? 'bg-danger/20 text-danger border-danger/30' :
                                    p.dignity === 'own' ? 'bg-accent/20 text-accent border-accent/30' :
                                    'bg-primary/20 text-primary border-primary/30'
                                  }`}>
                                    {p.dignity}
                                  </span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      );
                    })()}
                  </div>

                  <div className="text-sm border-t border-border/50 pt-4">
                    <p className="text-xs uppercase tracking-wider text-foreground/50 mb-3">Drishti (Aspects)</p>
                    {houseAspects.length === 0 ? (
                      <p className="text-foreground/40 italic text-sm">No planetary aspects fall on this house.</p>
                    ) : (
                      <div className="flex flex-col gap-3">
                        {houseAspects.map((a) => (
                          <div
                            key={`${a.name}-${a.aspect}`}
                            className="flex justify-between items-center bg-surface/30 p-3 rounded-lg border border-border/30"
                            data-testid={`drishti-${selectedHouse}-${a.name}-${a.aspect.split(" ")[0]}`}
                          >
                            <div className="flex flex-col">
                              <span className="font-serif font-medium text-base">{a.name}</span>
                              <span className="text-xs text-foreground/60">
                                {a.aspect} from house {a.fromHouse}
                              </span>
                            </div>
                            <span
                              className={`text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                                a.nature === "positive"
                                  ? "bg-success/10 text-success border-success/20"
                                  : "bg-danger/10 text-danger border-danger/20"
                              }`}
                            >
                              {a.nature === "positive" ? "Benefic" : "Malefic"}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </GlassCard>
              ) : (
                <GlassCard className="border-border/20 bg-surface/20 flex flex-col justify-center items-center text-center p-12 h-[520px] max-h-[520px]">
                  <div className="h-16 w-16 rounded-full bg-primary/10 flex items-center justify-center mb-6">
                    <svg className="w-8 h-8 text-primary/60" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 15l-2 5L9 9l11 4-5 2zm0 0l5 5M7.188 2.239l.777 2.897M5.136 7.965l-2.898-.777M13.95 4.05l-2.122 2.122m-5.657 5.656l-2.12 2.122" />
                    </svg>
                  </div>
                  <h3 className="font-serif text-xl font-medium mb-2">Inspect a Bhava</h3>
                  <p className="text-sm text-foreground/60 leading-relaxed max-w-sm">
                    Tap or click any house in the chart to reveal its cosmic significations, current planetary occupants, and aspects.
                  </p>
                </GlassCard>
              )}
            </div>
          )}
          
          {activeView === "divisional" && (
            <div className="flex flex-col gap-6">
              <div className="flex flex-wrap gap-2" role="tablist" aria-label="Divisional chart">
                {DIVISIONAL_CHART_NAMES.map(({ id, label }) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={divisionalChart === id}
                    onClick={() => setDivisionalChart(id)}
                    className={buttonVariants({
                      variant: divisionalChart === id ? "primary" : "outline",
                      size: "sm",
                    })}
                    data-testid={`divisional-tab-${id}`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr] items-start">
                <GlassCard className="flex items-center justify-center p-8 bg-background/40 h-[520px] max-h-[520px]">
                  <div className="w-full max-w-[420px] aspect-square">
                    {(() => {
                      const vargaPlanets = divisionalChartPlanets(
                        chart.divisional_charts[divisionalChart],
                      );
                      if (!vargaPlanets) {
                        return (
                          <p className="text-sm text-foreground/60 text-center">
                            Divisional chart {divisionalChart} is not available.
                          </p>
                        );
                      }
                      return <NorthIndianChart planets={vargaPlanets} />;
                    })()}
                  </div>
                </GlassCard>

                <GlassCard className="flex flex-col justify-center p-12 bg-surface/30 h-[520px] max-h-[520px] overflow-y-auto">
                  <p className="text-xs uppercase tracking-widest text-primary font-bold mb-2">
                    Divisional Chart
                  </p>
                  <h3 className="text-3xl font-serif font-medium mb-4">
                    {DIVISIONAL_CHART_NAMES.find((c) => c.id === divisionalChart)?.label}
                  </h3>
                  <div className="h-px w-12 bg-border mb-4"></div>
                  <p className="text-sm text-foreground/70 leading-relaxed">
                    Each varga divides a sign into equal parts and re-plots the
                    planets. D9 (Navamsa) is the most consulted chart — shedding light on
                    marriage, inner strength, and the true maturation of planetary energies over time.
                  </p>
                </GlassCard>
              </div>
            </div>
          )}
          
          {activeView === "dasha" && (
            <GlassCard className="p-6">
               <DashaTimeline dashas={chart.dashas} />
            </GlassCard>
          )}
          
          {activeView === "kp" && (
            <GlassCard className="p-6">
              <KPTable cusps={chart.kp_cusps} />
            </GlassCard>
          )}

          {activeView === "threeD" && (
            <ThreeDChartViewer chart={chart} kundliId={kundliId} />
          )}

          <PlanetTable planets={chart.planets} />
        </div>
      )}
    </div>
  );
}
