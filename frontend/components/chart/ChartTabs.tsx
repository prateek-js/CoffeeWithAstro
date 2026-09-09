"use client";

import { useState } from "react";

import { DashaTimeline } from "@/components/chart/DashaTimeline";
import { KPTable } from "@/components/chart/KPTable";
import { NorthIndianChart } from "@/components/chart/NorthIndianChart";
import { PlanetTable } from "@/components/chart/PlanetTable";
import { SouthIndianChart } from "@/components/chart/SouthIndianChart";
import { buttonVariants } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { useChart } from "@/hooks/useChart";
import { planetsAspectingHouse } from "@/lib/drishti";
import {
  DIVISIONAL_CHART_NAMES,
  divisionalChartPlanets,
  type HouseSystem,
} from "@/types/chart";

type ChartView = "north" | "south" | "dasha" | "divisional" | "kp";

const CHART_VIEWS: { id: ChartView; label: string }[] = [
  { id: "north", label: "North Indian" },
  { id: "south", label: "South Indian" },
  { id: "divisional", label: "Divisional" },
  { id: "dasha", label: "Dasha" },
  { id: "kp", label: "KP" },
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

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-4">
        <div className="flex gap-2" role="tablist">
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

        <label className="flex items-center gap-2 text-sm">
          House system
          <select
            value={houseSystem}
            onChange={(event) =>
              setHouseSystem(event.target.value as HouseSystem)
            }
            className="rounded-md border border-border bg-surface px-2 py-1"
            data-testid="house-system-select"
          >
            <option value="P">Placidus</option>
            <option value="W">Whole Sign</option>
          </select>
        </label>
      </div>

      {loading && <p className="text-sm text-foreground/70">Loading chart…</p>}
      {error && <p className="text-sm text-danger">{error}</p>}

      {chart && !loading && !error && (
        <div className="flex flex-col gap-6">
          {(activeView === "north" || activeView === "south") && (
            <div className="grid gap-6 md:grid-cols-2 items-start">
              <Card className="aspect-square max-w-md p-4 bg-surface border-border">
                {activeView === "north" && (
                  <NorthIndianChart 
                    planets={chart.planets} 
                    onSelectHouse={setSelectedHouse}
                    selectedHouse={selectedHouse}
                  />
                )}
                {activeView === "south" && (
                  <SouthIndianChart 
                    planets={chart.planets} 
                    onSelectHouse={setSelectedHouse}
                    selectedHouse={selectedHouse}
                  />
                )}
              </Card>

              {/* House Inspector Panel */}
              {selectedHouse !== null ? (
                <Card className="border-accent/40 bg-surface flex flex-col gap-4">
                  <div className="flex justify-between items-start">
                    <div>
                      <span className="text-xs uppercase tracking-wide text-foreground/60">
                        Bhava Inspector
                      </span>
                      <h3 className="text-lg font-serif font-semibold text-primary">
                        House {selectedHouse} — {HOUSE_KARAKAS[selectedHouse].title}
                      </h3>
                    </div>
                    <button 
                      type="button" 
                      onClick={() => setSelectedHouse(null)}
                      className="text-xs underline text-foreground/50 hover:text-foreground"
                    >
                      Clear
                    </button>
                  </div>

                  <div className="text-sm">
                    <p className="font-semibold text-foreground/85">Primary Karaka (Significator):</p>
                    <p className="mt-1 text-accent font-medium">{HOUSE_KARAKAS[selectedHouse].karaka}</p>
                  </div>

                  <div className="text-sm">
                    <p className="font-semibold text-foreground/85">Significations:</p>
                    <p className="mt-1 text-foreground/70 leading-relaxed">{HOUSE_KARAKAS[selectedHouse].significations}</p>
                  </div>

                  <div className="text-sm border-t border-border pt-3">
                    <p className="font-semibold text-foreground/85 mb-2">Occupying Planets:</p>
                    {(() => {
                      const occupants = chart.planets.filter((p) => p.house_number === selectedHouse);
                      if (occupants.length === 0) {
                        return <p className="text-foreground/50 italic text-xs">No planets occupy this house.</p>;
                      }
                      return (
                        <div className="flex flex-col gap-2 mt-2">
                          {occupants.map((p) => (
                            <div key={p.name} className="flex justify-between items-center bg-surface-muted p-2 rounded-md border border-border/50">
                              <div>
                                <span className="font-medium text-foreground">{p.name}</span>
                                <span className="text-xs text-foreground/60 ml-2">
                                  in {p.sign_name} ({p.degree_in_sign.toFixed(2)}°)
                                </span>
                              </div>
                              {p.dignity && p.dignity !== "neutral" && (
                                <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded border bg-surface text-accent border-accent/20">
                                  {p.dignity}
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      );
                    })()}
                  </div>

                  <div className="text-sm border-t border-border pt-3">
                    <p className="font-semibold text-foreground/85 mb-2">Drishti (Planetary Aspects):</p>
                    {(() => {
                      const aspects = planetsAspectingHouse(
                        chart.planets.filter((p) => p.name !== "Ascendant"),
                        selectedHouse,
                      );
                      if (aspects.length === 0) {
                        return <p className="text-foreground/50 italic text-xs">No planetary aspects fall on this house.</p>;
                      }
                      return (
                        <div className="flex flex-col gap-2 mt-2">
                          {aspects.map((a) => (
                            <div
                              key={`${a.name}-${a.aspect}`}
                              className="flex justify-between items-center bg-surface-muted p-2 rounded-md border border-border/50"
                              data-testid={`drishti-${selectedHouse}-${a.name}-${a.aspect.split(" ")[0]}`}
                            >
                              <div>
                                <span className="font-medium text-foreground">{a.name}</span>
                                <span className="text-xs text-foreground/60 ml-2">
                                  {a.aspect} from house {a.fromHouse}
                                </span>
                              </div>
                              <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded border bg-surface text-primary border-primary/20">
                                drishti
                              </span>
                            </div>
                          ))}
                        </div>
                      );
                    })()}
                  </div>
                </Card>
              ) : (
                <Card className="border-border/60 bg-surface-muted flex flex-col justify-center items-center text-center p-8 h-full min-h-[300px]">
                  <p className="text-sm text-foreground/65 leading-relaxed max-w-sm">
                    Tap or click any house/sign on the chart to inspect its occupants, significations, and cosmic dignity status.
                  </p>
                </Card>
              )}
            </div>
          )}
          {activeView === "divisional" && (
            <div className="flex flex-col gap-4">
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

              <div className="grid gap-6 md:grid-cols-2 items-start">
                <Card className="aspect-square max-w-md p-4 bg-surface border-border">
                  {(() => {
                    const vargaPlanets = divisionalChartPlanets(
                      chart.divisional_charts[divisionalChart],
                    );
                    if (!vargaPlanets) {
                      return (
                        <p className="text-sm text-foreground/60">
                          Divisional chart {divisionalChart} is not available.
                        </p>
                      );
                    }
                    return <NorthIndianChart planets={vargaPlanets} />;
                  })()}
                </Card>

                <Card className="border-border/60 bg-surface-muted flex flex-col justify-center p-8">
                  <p className="text-xs uppercase tracking-wide text-foreground/60">
                    Divisional chart
                  </p>
                  <h3 className="text-lg font-serif font-semibold text-primary">
                    {DIVISIONAL_CHART_NAMES.find((c) => c.id === divisionalChart)?.label}
                  </h3>
                  <p className="mt-2 text-sm text-foreground/65 leading-relaxed">
                    Each varga divides a sign into equal parts and re-plots the
                    planets. D9 (Navamsa) is the most consulted chart —
                    marriage, inner strength, and the maturation of planets.
                  </p>
                </Card>
              </div>
            </div>
          )}
          {activeView === "dasha" && <DashaTimeline dashas={chart.dashas} />}
          {activeView === "kp" && <KPTable cusps={chart.kp_cusps} />}

          <PlanetTable planets={chart.planets} />
        </div>
      )}
    </div>
  );
}
