"use client";

import { useMemo, useState } from "react";

import { DashaTimeline } from "@/components/chart/DashaTimeline";
import { KPTable } from "@/components/chart/KPTable";
import { NorthIndianChart } from "@/components/chart/NorthIndianChart";
import { PlanetTable } from "@/components/chart/PlanetTable";
import { SouthIndianChart } from "@/components/chart/SouthIndianChart";
import { ThreeDChartViewer } from "@/components/chart/ThreeDChartViewer";
import { TransitTimeline } from "@/components/chart/TransitTimeline";
import { MoonTransitChart } from "@/components/chart/MoonTransitChart";
import { NavataraReport } from "@/components/chart/NavataraReport";
import { FeatureGate } from "@/components/feature-flags/FeatureGate";
import { useFeatureAccess } from "@/components/feature-flags/FeatureFlagsProvider";
import { ChartExpandModal } from "@/components/chart/ChartExpandModal";
import { CosmicBrewLoader } from "@/components/ui/CosmicBrewLoader";
import { GlassCard } from "@/components/ui/GlassCard";
import { Tabs } from "@/components/ui/Tabs";
import { useChart } from "@/hooks/useChart";
import { useTransitChart } from "@/hooks/useTransitChart";
import type { FeatureKey } from "@/lib/feature-flags";
import {
  aspectSourceHouseCounts,
  aspectSourceHouseNatures,
  aspectTargetHouseCounts,
  aspectTargetHouseNatures,
  aspectsCastFromHouse,
  planetsAspectingHouse,
} from "@/lib/drishti";
import {
  DEFAULT_LAGNA_HOUSE,
  natalAscSignIndex,
  rotateChart,
  signIndexOfHouse,
} from "@/lib/chart-rotation";
import { isPlanetRetrograde } from "@/lib/planet-status";
import {
  DIVISIONAL_CHART_NAMES,
  SIGN_NAMES,
  divisionalChartPlanets,
  transitChartPlanets,
  type HouseSystem,
} from "@/types/chart";

type ChartView =
  | "north"
  | "south"
  | "divisional"
  | "transit"
  | "moonTransit"
  | "timeline"
  | "dasha"
  | "navatara"
  | "kp"
  | "threeD";

/**
 * A view with `feature` set is governed by that runtime flag (TASK-039):
 * hidden/pending drops its tab, locked/disabled replaces its content with a
 * notice. `title` names the view in those notices.
 */
const CHART_VIEWS: { id: ChartView; label: string; title: string; feature?: FeatureKey }[] = [
  { id: "north", label: "North Indian", title: "North Indian chart" },
  { id: "south", label: "South Indian", title: "South Indian chart" },
  { id: "divisional", label: "Divisional", title: "Divisional charts", feature: "divisional_charts" },
  { id: "transit", label: "Transit", title: "The transit chart", feature: "transit_chart" },
  { id: "moonTransit", label: "🌙 Moon Transit", title: "The Moon transit chart", feature: "moon_transit" },
  { id: "timeline", label: "Timeline", title: "The transit timeline", feature: "transit_timeline" },
  { id: "dasha", label: "Dasha", title: "Dasha" },
  { id: "navatara", label: "Navatara", title: "Navatara Chakra", feature: "navatara_report" },
  { id: "kp", label: "KP", title: "The KP table", feature: "kp_table" },
  { id: "threeD", label: "3D Celestial", title: "The 3D celestial chart", feature: "three_d_chart" },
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
  kundliName?: string;
}

export function ChartTabs({ kundliId, kundliName }: ChartTabsProps) {
  const { chart, loading, error, houseSystem, setHouseSystem } =
    useChart(kundliId);
  // TASK-034: fetched lazily-but-unconditionally (hooks can't be
  // conditional); the fetch only fires once, on mount, and the Transit tab
  // is the sole renderer of the result. Skipped for the 3D tab's internals
  // — see useTransitChart's doc comment for why this isn't part of useChart.
  const transit = useTransitChart(kundliId, houseSystem);
  const transitPlanets = chart ? transitChartPlanets(chart) : null;
  const transitOverlayPlanets = chart && transit.chart
    ? transitChartPlanets(transit.chart)
    : null;
  const featureAccess = useFeatureAccess();
  const visibleViews = CHART_VIEWS.filter(
    (view) =>
      !view.feature ||
      (featureAccess[view.feature] !== "hidden" && featureAccess[view.feature] !== "pending"),
  );
  const [selectedView, setActiveView] = useState<ChartView>("north");
  // If the selected view's flag flips to hidden while it is open, fall back
  // to the default view rather than rendering a tab that no longer exists.
  const activeView: ChartView = visibleViews.some((view) => view.id === selectedView)
    ? selectedView
    : "north";
  const activeDefinition = CHART_VIEWS.find((view) => view.id === activeView);
  // A locked/disabled view keeps its tab but shows a notice instead of content.
  const blockedFeature =
    activeDefinition?.feature &&
    (featureAccess[activeDefinition.feature] === "locked" ||
      featureAccess[activeDefinition.feature] === "disabled")
      ? activeDefinition.feature
      : null;
  const isView = (id: ChartView) => activeView === id && !blockedFeature;
  const [selectedHouse, setSelectedHouse] = useState<number | null>(null);
  const [divisionalChart, setDivisionalChart] = useState("D9");
  const [isExpanded, setIsExpanded] = useState(false);
  const [lagnaHouse, setLagnaHouse] = useState(DEFAULT_LAGNA_HOUSE);

  const rotated = useMemo(
    () => (chart ? rotateChart(chart.planets, lagnaHouse) : null),
    [chart, lagnaHouse],
  );
  const viewPlanets = rotated?.planets ?? [];
  const isRotated = lagnaHouse !== DEFAULT_LAGNA_HOUSE;

  function handleLagnaHouseChange(house: number) {
    setLagnaHouse(house);
    setSelectedHouse(null);
  }

  function renderLagnaSelector(testId: string) {
    const natalAsc = chart ? natalAscSignIndex(chart.planets) : 0;
    return (
      <div className="flex items-center gap-2">
        <label className="flex items-center gap-2 text-xs font-medium text-foreground/70">
          Lagna from
          <select
            value={lagnaHouse}
            onChange={(event) => handleLagnaHouseChange(Number(event.target.value))}
            className="w-48 rounded-lg border border-border bg-surface/90 px-2 py-1.5 text-xs font-semibold text-foreground outline-none backdrop-blur-md transition-colors focus:border-primary"
            data-testid={testId}
          >
            {Array.from({ length: 12 }, (_, i) => i + 1).map((house) => (
              <option key={house} value={house}>
                {house === DEFAULT_LAGNA_HOUSE
                  ? `House 1 — ${SIGN_NAMES[signIndexOfHouse(natalAsc, house)]} (natal)`
                  : `House ${house} — ${SIGN_NAMES[signIndexOfHouse(natalAsc, house)]}`}
              </option>
            ))}
          </select>
        </label>
        <div className="flex w-16 shrink-0 justify-start">
          {isRotated && (
            <button
              type="button"
              onClick={() => handleLagnaHouseChange(DEFAULT_LAGNA_HOUSE)}
              className="rounded-lg border border-border bg-surface/90 px-2 py-1.5 text-xs font-semibold text-foreground/80 transition-colors hover:border-primary/60 hover:text-foreground"
              data-testid={`${testId}-reset`}
            >
              Reset
            </button>
          )}
        </div>
      </div>
    );
  }

  const [aspectMode, setAspectMode] = useState<"outgoing" | "incoming">("outgoing");

  const outgoingAspects =
    chart && selectedHouse !== null
      ? aspectsCastFromHouse(
          viewPlanets.filter((p) => p.name !== "Ascendant"),
          selectedHouse,
        )
      : [];
  const incomingAspects =
    chart && selectedHouse !== null
      ? planetsAspectingHouse(
          viewPlanets.filter((p) => p.name !== "Ascendant"),
          selectedHouse,
        )
      : [];

  const houseAspects = aspectMode === "outgoing" ? outgoingAspects : incomingAspects;

  const aspectedHouses =
    aspectMode === "outgoing"
      ? aspectTargetHouseNatures(outgoingAspects)
      : aspectSourceHouseNatures(incomingAspects);

  const aspectCounts =
    aspectMode === "outgoing"
      ? aspectTargetHouseCounts(outgoingAspects)
      : aspectSourceHouseCounts(incomingAspects);

  function renderHouseInspectorContent() {
    if (!chart) return null;
    if (selectedHouse === null) {
      return (
        <GlassCard className="border-border/20 bg-surface/20 flex flex-col justify-center items-center text-center p-8 sm:p-12 min-h-[580px] lg:min-h-[620px] max-h-[620px]">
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
      );
    }

    const occupants = viewPlanets.filter((p) => p.house_number === selectedHouse);

    return (
      <GlassCard className="flex flex-col gap-6 bg-surface/40 backdrop-blur-xl border-accent/30 shadow-[0_0_40px_rgba(245,158,11,0.05)] min-h-[580px] lg:min-h-[620px] max-h-[620px] overflow-y-auto p-6">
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
          {occupants.length === 0 ? (
            <p className="text-foreground/40 italic text-sm">No planets occupy this house.</p>
          ) : (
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
          )}
        </div>

        <div className="text-sm border-t border-border/50 pt-4">
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs uppercase tracking-wider text-foreground/50 font-semibold">
              {aspectMode === "outgoing" ? "Drishti Cast (To other Houses)" : "Drishti Received (From other Houses)"}
            </p>
            <div className="flex items-center rounded-lg border border-border/40 p-0.5 bg-surface/50 text-[10px]">
              <button
                type="button"
                onClick={() => setAspectMode("outgoing")}
                className={`px-2 py-0.5 rounded-md font-medium transition-all ${
                  aspectMode === "outgoing"
                    ? "bg-primary text-white shadow-sm font-semibold"
                    : "text-foreground/60 hover:text-foreground"
                }`}
                data-testid="aspect-mode-outgoing"
              >
                Cast ↗
              </button>
              <button
                type="button"
                onClick={() => setAspectMode("incoming")}
                className={`px-2 py-0.5 rounded-md font-medium transition-all ${
                  aspectMode === "incoming"
                    ? "bg-primary text-white shadow-sm font-semibold"
                    : "text-foreground/60 hover:text-foreground"
                }`}
                data-testid="aspect-mode-incoming"
              >
                Received ↙
              </button>
            </div>
          </div>

          {houseAspects.length === 0 ? (
            <p className="text-foreground/40 italic text-sm">
              {aspectMode === "outgoing"
                ? "No planetary aspects cast from this house."
                : "No planetary aspects fall on this house."}
            </p>
          ) : (
            <div className="flex flex-col gap-3">
              {houseAspects.map((a) => (
                <div
                  key={`${a.name}-${a.aspect}-${a.targetHouse ?? a.fromHouse}`}
                  className="flex justify-between items-center bg-surface/30 p-3 rounded-lg border border-border/30"
                  data-testid={`drishti-${selectedHouse}-${a.name}-${a.aspect.split(" ")[0]}`}
                >
                  <div className="flex flex-col">
                    <span className="font-serif font-medium text-base text-foreground">{a.name}</span>
                    <span className="text-xs text-foreground/70">
                      {aspectMode === "outgoing"
                        ? `${a.aspect} on House ${a.targetHouse}`
                        : `${a.aspect} from House ${a.fromHouse}`}
                    </span>
                    <span className="text-[11px] italic text-foreground/40 mt-0.5">
                      {a.natureReason}
                    </span>
                  </div>
                  <span
                    className={`shrink-0 text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full border ${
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
    );
  }

  function renderTransitDetailsContent() {
    return (
      <GlassCard className="flex flex-col gap-4 p-6 bg-surface/40 min-h-[580px] lg:min-h-[620px] max-h-[620px] overflow-y-auto">
        <div>
          <p className="text-xs uppercase tracking-widest text-primary font-bold">
            Gochara (Transits)
          </p>
          <h3 className="text-2xl font-serif font-medium mt-1">
            {transit.transitDate}
          </h3>
          <p className="text-sm text-foreground/70 mt-2 leading-relaxed">
            Today&apos;s real planetary positions plotted against
            your natal houses. Marked glyphs are transits; icons
            in the same cell show the natal placement for
            comparison.
          </p>
        </div>

        {/* Legend */}
        <div className="flex items-center gap-4 text-xs text-foreground/70">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-foreground/70" />
            Natal
          </span>
          <span className="flex items-center gap-1.5">
            <span
              className="inline-block h-2.5 w-2.5 rounded-full border border-dashed border-accent"
              data-testid="transit-legend-swatch"
            />
            Transit (today)
          </span>
        </div>

        <div className="text-sm border-t border-border/50 pt-4">
          <p className="text-xs uppercase tracking-wider text-foreground/50 mb-3">
            Transit Positions
          </p>
          {transitOverlayPlanets && transitOverlayPlanets.length > 0 ? (
            <div className="flex flex-col gap-3">
              {transitOverlayPlanets.map((p) => (
                <div
                  key={p.name}
                  className="flex justify-between items-center bg-surface/30 p-3 rounded-lg border border-border/30"
                  data-testid={`transit-planet-${p.name}`}
                >
                  <div className="flex flex-col">
                    <span className="font-serif font-medium text-base text-accent">
                      {p.name}
                      {isPlanetRetrograde(p) && (
                        <span className="ml-1 text-[10px] uppercase tracking-wider text-foreground/60">
                          Retrograde
                        </span>
                      )}
                    </span>
                    <span className="text-xs text-foreground/60">
                      House {p.house_number} · {p.sign_name} (
                      {p.degree_in_sign.toFixed(2)}°)
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-foreground/40 italic text-sm">
              Transit positions unavailable.
            </p>
          )}
        </div>
      </GlassCard>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-4 border-b border-border pb-4">
        <Tabs
          items={visibleViews.map((view) => ({
            id: view.id,
            label:
              view.feature && featureAccess[view.feature] === "locked"
                ? `${view.label} 🔒`
                : view.label,
            testId: `chart-tab-${view.id}`,
          }))}
          active={activeView}
          onChange={setActiveView}
          size="sm"
          className="overflow-x-auto"
        />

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
          {blockedFeature && activeDefinition && (
            <FeatureGate feature={blockedFeature} title={activeDefinition.title}>
              {null}
            </FeatureGate>
          )}

          {(isView("north") || isView("south")) && (
            <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr] items-start">
              <GlassCard className="flex flex-col items-center justify-center p-6 md:p-8 bg-background/40 min-h-[580px] lg:min-h-[620px] relative group">
                <div className="flex w-full flex-wrap items-center justify-between gap-3 pb-4">
                  {renderLagnaSelector("lagna-house-select")}
                  <button
                    type="button"
                    onClick={() => setIsExpanded(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-border/80 bg-surface/90 px-3 py-1.5 text-xs font-semibold text-foreground/80 backdrop-blur-md transition-all hover:bg-surface hover:text-foreground hover:border-primary/60 shadow-sm"
                    title="Expand Chart (Fullscreen)"
                    aria-label="Expand Chart"
                    data-testid="expand-chart-button"
                  >
                    <svg className="w-4 h-4 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 3.75v4.5m0-4.5h4.5m-4.5 0L9 9M3.75 20.25v-4.5m0 4.5h4.5m-4.5 0L9 15M20.25 3.75h-4.5m4.5 0v4.5m0-4.5L15 9m5.25 11.25h-4.5m4.5 0v-4.5m0 4.5L15 15" />
                    </svg>
                    <span>Expand</span>
                  </button>
                </div>

                <div className="w-full max-w-[540px] shrink-0 aspect-square flex items-center justify-center">
                  {isView("north") && (
                    <NorthIndianChart
                      planets={viewPlanets}
                      ascSignIndex={rotated?.ascSignIndex}
                      onSelectHouse={setSelectedHouse}
                      selectedHouse={selectedHouse}
                      aspectedHouses={aspectedHouses}
                      aspectCounts={aspectCounts}
                    />
                  )}
                  {isView("south") && (
                    <SouthIndianChart
                      planets={viewPlanets}
                      ascSignIndex={rotated?.ascSignIndex}
                      onSelectHouse={setSelectedHouse}
                      selectedHouse={selectedHouse}
                      aspectedHouses={aspectedHouses}
                      aspectCounts={aspectCounts}
                    />
                  )}
                </div>
              </GlassCard>

              {renderHouseInspectorContent()}
            </div>
          )}
          
          {isView("divisional") && (
            <div className="flex flex-col gap-6">
              <Tabs
                items={DIVISIONAL_CHART_NAMES.map(({ id, label }) => ({
                  id,
                  label,
                  testId: `divisional-tab-${id}`,
                }))}
                active={divisionalChart}
                onChange={setDivisionalChart}
                ariaLabel="Divisional chart"
                size="sm"
                className="flex-wrap"
              />

              <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr] items-start">
                <GlassCard className="flex flex-col items-center justify-center p-6 md:p-8 bg-background/40 min-h-[580px] lg:min-h-[620px] relative group">
                  <button
                    type="button"
                    onClick={() => setIsExpanded(true)}
                    className="absolute top-4 right-4 z-10 inline-flex items-center gap-1.5 rounded-xl border border-border/80 bg-surface/90 px-3 py-1.5 text-xs font-semibold text-foreground/80 backdrop-blur-md transition-all hover:bg-surface hover:text-foreground hover:border-primary/60 shadow-sm"
                    title="Expand Chart (Fullscreen)"
                    aria-label="Expand Divisional Chart"
                    data-testid="expand-divisional-chart-button"
                  >
                    <svg className="w-4 h-4 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 3.75v4.5m0-4.5h4.5m-4.5 0L9 9M3.75 20.25v-4.5m0 4.5h4.5m-4.5 0L9 15M20.25 3.75h-4.5m4.5 0v4.5m0-4.5L15 9m5.25 11.25h-4.5m4.5 0v-4.5m0 4.5L15 15" />
                    </svg>
                    <span>Expand</span>
                  </button>

                  <div className="w-full max-w-[540px] aspect-square flex items-center justify-center">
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

                <GlassCard className="flex flex-col justify-center p-8 sm:p-12 bg-surface/30 min-h-[580px] lg:min-h-[620px] max-h-[620px] overflow-y-auto">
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
          
          {isView("transit") && (
            <div className="flex flex-col gap-6">
              {transit.loading && (
                <GlassCard className="p-8 my-4 flex items-center justify-center">
                  <CosmicBrewLoader
                    title="Brewing Today's Transits..."
                    subtitle="Calculating current planetary positions"
                  />
                </GlassCard>
              )}

              {transit.error && (
                <GlassCard className="border-danger/20 bg-danger/5">
                  <p className="text-sm text-danger">{transit.error}</p>
                </GlassCard>
              )}

              {transit.chart && !transit.loading && !transit.error && (
                <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr] items-start">
                  <GlassCard className="flex flex-col items-center justify-center p-6 md:p-8 bg-background/40 min-h-[580px] lg:min-h-[620px] relative group">
                    <button
                      type="button"
                      onClick={() => setIsExpanded(true)}
                      className="absolute top-4 right-4 z-10 inline-flex items-center gap-1.5 rounded-xl border border-border/80 bg-surface/90 px-3 py-1.5 text-xs font-semibold text-foreground/80 backdrop-blur-md transition-all hover:bg-surface hover:text-foreground hover:border-primary/60 shadow-sm"
                      title="Expand Chart (Fullscreen)"
                      aria-label="Expand Transit Chart"
                      data-testid="expand-transit-chart-button"
                    >
                      <svg className="w-4 h-4 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 3.75v4.5m0-4.5h4.5m-4.5 0L9 9M3.75 20.25v-4.5m0 4.5h4.5m-4.5 0L9 15M20.25 3.75h-4.5m4.5 0v4.5m0-4.5L15 9m5.25 11.25h-4.5m4.5 0v-4.5m0 4.5L15 15" />
                      </svg>
                      <span>Expand</span>
                    </button>

                    <div className="w-full max-w-[540px] aspect-square flex items-center justify-center">
                      <NorthIndianChart
                        planets={transit.chart.planets}
                        transitPlanets={transitOverlayPlanets ?? undefined}
                      />
                    </div>
                  </GlassCard>

                  {renderTransitDetailsContent()}
                </div>
              )}
            </div>
          )}

          {isView("moonTransit") && (
            <MoonTransitChart natalChart={chart} kundliId={kundliId} />
          )}

          {isView("dasha") && (
            <GlassCard className="p-6">
               <DashaTimeline dashas={chart.dashas} />
            </GlassCard>
          )}
          
          {isView("navatara") && (
            <GlassCard className="p-6">
              <NavataraReport
                chart={chart}
                transitChart={transit.chart}
                transitLoading={transit.loading}
                transitError={transit.error}
                kundliName={kundliName}
              />
            </GlassCard>
          )}

          {isView("kp") && (
            <GlassCard className="p-6">
              <KPTable cusps={chart.kp_cusps} />
            </GlassCard>
          )}

          {isView("threeD") && (
            <ThreeDChartViewer chart={chart} kundliId={kundliId} />
          )}

          {isView("timeline") && (
            <TransitTimeline chart={chart} kundliId={kundliId} />
          )}

          <PlanetTable planets={chart.planets} />

          {/* Fullscreen Expand Modal */}
          <ChartExpandModal
            isOpen={isExpanded}
            onClose={() => setIsExpanded(false)}
            title={
              isView("north")
                ? "North Indian Birth Chart"
                : isView("south")
                ? "South Indian Birth Chart"
                : isView("divisional")
                ? `Divisional Chart — ${DIVISIONAL_CHART_NAMES.find((c) => c.id === divisionalChart)?.label ?? divisionalChart}`
                : "Current Transit Chart (Gochara)"
            }
            subtitle={
              isRotated && (isView("north") || isView("south"))
                ? `Bhava chart — House ${lagnaHouse} (${SIGN_NAMES[rotated?.ascSignIndex ?? 0]}) taken as Lagna`
                : "Expanded high-resolution view with interactive house inspector"
            }
            controls={
              isView("north") || isView("south")
                ? renderLagnaSelector("modal-lagna-house-select")
                : undefined
            }
            inspector={
              (isView("north") || isView("south"))
                ? renderHouseInspectorContent()
                : isView("divisional")
                ? (
                    <div className="flex flex-col gap-4 p-6 bg-surface/50 rounded-2xl border border-border/50">
                      <h4 className="font-serif text-lg font-bold">
                        {DIVISIONAL_CHART_NAMES.find((c) => c.id === divisionalChart)?.label}
                      </h4>
                      <p className="text-sm text-foreground/70 leading-relaxed">
                        Each varga divides a sign into equal parts and re-plots the
                        planets. D9 (Navamsa) is the most consulted chart — shedding light on
                        marriage, inner strength, and the true maturation of planetary energies over time.
                      </p>
                    </div>
                  )
                : isView("transit")
                ? renderTransitDetailsContent()
                : undefined
            }
          >
            {isView("north") && (
              <NorthIndianChart
                planets={viewPlanets}
                ascSignIndex={rotated?.ascSignIndex}
                onSelectHouse={setSelectedHouse}
                selectedHouse={selectedHouse}
                aspectedHouses={aspectedHouses}
                aspectCounts={aspectCounts}
              />
            )}
            {isView("south") && (
              <SouthIndianChart
                planets={viewPlanets}
                ascSignIndex={rotated?.ascSignIndex}
                onSelectHouse={setSelectedHouse}
                selectedHouse={selectedHouse}
                aspectedHouses={aspectedHouses}
                aspectCounts={aspectCounts}
              />
            )}
            {isView("divisional") && (
              <NorthIndianChart
                planets={divisionalChartPlanets(chart.divisional_charts[divisionalChart]) ?? chart.planets}
              />
            )}
            {isView("transit") && transit.chart && (
              <NorthIndianChart
                planets={transit.chart.planets}
                transitPlanets={transitOverlayPlanets ?? undefined}
              />
            )}
          </ChartExpandModal>
        </div>
      )}
    </div>
  );
}
