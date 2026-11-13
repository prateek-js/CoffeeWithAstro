"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { ChartViewMenu, type ChartNavGroup, type ChartNavView } from "@/components/chart/ChartViewMenu";
import { useCommands } from "@/components/command/CommandProvider";
import { ArudhaPadas } from "@/components/chart/jaimini/ArudhaPadas";
import { CharaDashaView } from "@/components/chart/jaimini/CharaDashaView";
import { DashaTimeline } from "@/components/chart/DashaTimeline";
import { JaiminiOverview } from "@/components/chart/jaimini/JaiminiOverview";
import { JaiminiReading } from "@/components/chart/jaimini/JaiminiReading";
import { KarakaTable } from "@/components/chart/jaimini/KarakaTable";
import { SaturnPeriods } from "@/components/chart/SaturnPeriods";
import { KPTable } from "@/components/chart/KPTable";
import { NorthIndianChart } from "@/components/chart/NorthIndianChart";
import { PlanetTable } from "@/components/chart/PlanetTable";
import { SouthIndianChart } from "@/components/chart/SouthIndianChart";
import { ThreeDChartViewer } from "@/components/chart/ThreeDChartViewer";
import { TransitChart } from "@/components/chart/TransitChart";
import { NavataraReport } from "@/components/chart/NavataraReport";
import { FeatureGate } from "@/components/feature-flags/FeatureGate";
import { useFeatureAccess } from "@/components/feature-flags/FeatureFlagsProvider";
import { ChartExpandModal } from "@/components/chart/ChartExpandModal";
import { CosmicBrewLoader } from "@/components/ui/CosmicBrewLoader";
import { GlassCard } from "@/components/ui/GlassCard";
import { Tabs } from "@/components/ui/Tabs";
import { useAstrologySystem, type AstrologySystem } from "@/hooks/useAstrologySystem";
import { useChart } from "@/hooks/useChart";
import { useJaiminiReading } from "@/hooks/useJaiminiReading";
import { useTransitChart } from "@/hooks/useTransitChart";
import type { Command } from "@/lib/command-palette";
import type { FeatureKey } from "@/lib/feature-flags";
import { jaiminiDisplayPlanets } from "@/lib/jaimini";
import {
  aspectHousePairCounts,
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
import {
  DIVISIONAL_CHART_NAMES,
  SIGN_NAMES,
  divisionalChartPlanets,
  type HouseSystem,
} from "@/types/chart";

type ChartView =
  | "north"
  | "south"
  | "divisional"
  | "transit"
  | "dasha"
  | "saturn"
  | "navatara"
  | "kp"
  | "threeD"
  | "jaiminiChart"
  | "jaiminiKarakas"
  | "jaiminiPadas"
  | "jaiminiDasha"
  | "jaiminiReading";

/**
 * A view with `feature` set is governed by that runtime flag (TASK-039):
 * hidden drops its tab (pending keeps it — see visibleViews), locked/disabled
 * replaces its content with a
 * notice. `title` names the view in those notices.
 */
const CHART_VIEWS: { id: ChartView; label: string; title: string; feature?: FeatureKey }[] = [
  { id: "north", label: "North Indian", title: "North Indian chart" },
  { id: "south", label: "South Indian", title: "South Indian chart" },
  { id: "divisional", label: "Divisional", title: "Divisional charts", feature: "divisional_charts" },
  { id: "transit", label: "Transit", title: "The transit chart", feature: "transit_chart" },
  { id: "dasha", label: "Dasha", title: "Dasha" },
  { id: "saturn", label: "Sade Sati", title: "Sade Sati & Dhaiya" },
  { id: "navatara", label: "Navatara", title: "Navatara Chakra", feature: "navatara_report" },
  { id: "kp", label: "KP", title: "The KP table", feature: "kp_table" },
  { id: "threeD", label: "3D Celestial", title: "The 3D celestial chart", feature: "three_d_chart" },
];

const JAIMINI_VIEWS: { id: ChartView; label: string; title: string; feature?: FeatureKey }[] = [
  { id: "jaiminiChart", label: "Chart", title: "Jaimini chart" },
  { id: "jaiminiKarakas", label: "Karakas", title: "Chara Karakas" },
  { id: "jaiminiPadas", label: "Padas", title: "Arudha Padas" },
  { id: "jaiminiDasha", label: "Chara Dasha", title: "Chara Dasha" },
  { id: "jaiminiReading", label: "Reading", title: "Jaimini life reading", feature: "jaimini_reading" },
];

/** Parashari views grouped into the sections shown in the chart navigation. */
const CHART_GROUPS: { id: string; label: string; views: ChartView[] }[] = [
  { id: "charts", label: "Charts", views: ["north", "south", "divisional", "threeD"] },
  { id: "timing", label: "Timing", views: ["dasha", "saturn", "transit"] },
  { id: "analysis", label: "Analysis", views: ["navatara", "kp"] },
];

const ASTROLOGY_SYSTEMS: { id: AstrologySystem; label: string }[] = [
  { id: "parashari", label: "Parashari" },
  { id: "jaimini", label: "Jaimini" },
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
  /** View id from the URL (?view=transit); ignored when unknown. */
  initialView?: string;
}

export function ChartTabs({ kundliId, kundliName, initialView }: ChartTabsProps) {
  const { chart, loading, error, houseSystem, setHouseSystem } =
    useChart(kundliId);
  // Today's transit chart, consumed by the Navatara report (the merged
  // Transit tab runs its own simulator and does not use this fetch).
  const transit = useTransitChart(kundliId, houseSystem);
  // Owned here so a generated reading survives tab switches (each one costs a quota unit).
  const jaiminiReading = useJaiminiReading(kundliId);
  const featureAccess = useFeatureAccess();
  const [system, setSystem] = useAstrologySystem();
  const visibleViews: { id: ChartView; label: string; title: string; feature?: FeatureKey }[] = (
    system === "jaimini" ? JAIMINI_VIEWS : CHART_VIEWS
  ).filter((view) => !view.feature || featureAccess[view.feature] !== "hidden");
  // The URL (?view=transit) is a live instruction, not just an initial
  // value: the nav sits in the layout, so clicking Moon Transit while
  // ALREADY on the chart page keeps ChartTabs mounted and only changes
  // this prop — a useState initializer would never re-run. Sync the
  // selection to the (validated) prop whenever it changes. An absent or
  // unknown view resolves to "north", so clicking plain "Birth Chart"
  // after ?view=transit also lands back on the birth chart.
  const initialResolved: ChartView = [...CHART_VIEWS, ...JAIMINI_VIEWS].some(
    (view) => view.id === initialView,
  )
    ? (initialView as ChartView)
    : "north";
  const [selectedView, setActiveView] = useState<ChartView>(initialResolved);
  useEffect(() => {
    setActiveView(initialResolved);
  }, [initialResolved]);
  // If the selected view's flag flips to hidden (or the astrology system
  // changes) while it is open, fall back to the system's first view rather
  // than rendering a tab that no longer exists.
  //
  // "pending" deliberately keeps the tab listed AND the selection stable:
  // flags poll every 60 s and on tab focus, and briefly resolving pending
  // must not eject the user from the view they are reading (Transit →
  // North Indian) nor remount its data hooks. A pending view's content
  // stays gated by blockedFeature/isView exactly like a locked one.
  const activeView: ChartView = visibleViews.some((view) => view.id === selectedView)
    ? selectedView
    : visibleViews[0].id;

  // Sections only list views that are currently visible; empty ones vanish.
  const navGroups: ChartNavGroup[] =
    system === "jaimini"
      ? [{ id: "jaimini", label: "Jaimini", views: visibleViews.map(navView) }]
      : CHART_GROUPS.map((group) => ({
          id: group.id,
          label: group.label,
          views: group.views
            .map((id) => visibleViews.find((view) => view.id === id))
            .filter((view): view is NonNullable<typeof view> => view !== undefined)
            .map(navView),
        })).filter((group) => group.views.length > 0);

  function selectView(view: ChartView) {
    setActiveView(view);
  }

  function navView(view: { id: ChartView; label: string; feature?: FeatureKey }): ChartNavView {
    return {
      id: view.id,
      label:
        view.feature && featureAccess[view.feature] === "locked" ? `${view.label} 🔒` : view.label,
    };
  }
  const activeDefinition = [...CHART_VIEWS, ...JAIMINI_VIEWS].find((view) => view.id === activeView);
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
  const [showPlanets, setShowPlanets] = useState(false);
  const [lagnaHouse, setLagnaHouse] = useState(DEFAULT_LAGNA_HOUSE);

  // Palette commands for this page. Handlers go through a ref, so the list
  // re-registers only when something it shows changes, not on every render.
  const actions = useRef({ selectView, setSystem, setHouseSystem, setDivisionalChart });
  useEffect(() => {
    actions.current = { selectView, setSystem, setHouseSystem, setDivisionalChart };
  });
  const viewsKey = visibleViews
    .map((view) => `${view.id}${view.feature && featureAccess[view.feature] === "locked" ? "!" : ""}`)
    .join("|");
  const chartCommands = useMemo<Command[]>(() => {
    const views = viewsKey.split("|").map((entry) => ({ id: entry.replace("!", "") as ChartView, locked: entry.endsWith("!") }));
    const list: Command[] = [];
    for (const { id, locked } of views) {
      const definition = [...CHART_VIEWS, ...JAIMINI_VIEWS].find((view) => view.id === id);
      if (!definition) continue;
      list.push({
        id: `chart:view:${id}`,
        label: `Show ${definition.label}`,
        group: system === "jaimini" ? "Jaimini views" : "Chart views",
        hint: locked ? "Premium" : undefined,
        keywords: [definition.title],
        active: id === activeView,
        run: () => actions.current.selectView(id),
      });
    }
    const otherSystem = system === "jaimini" ? "parashari" : "jaimini";
    list.push({
      id: "chart:system",
      label: `Switch to ${otherSystem === "jaimini" ? "Jaimini" : "Parashari"} astrology`,
      group: "Chart settings",
      keywords: ["system", "parashari", "jaimini"],
      run: () => actions.current.setSystem(otherSystem),
    });
    if (system === "parashari") {
      for (const [code, name] of [["P", "Placidus"], ["W", "Whole Sign"]] as const) {
        list.push({
          id: `chart:houses:${code}`,
          label: `House system: ${name}`,
          group: "Chart settings",
          keywords: ["houses", "bhava"],
          active: houseSystem === code,
          run: () => actions.current.setHouseSystem(code),
        });
      }
      if (views.some((view) => view.id === "divisional")) {
        for (const { id, label } of DIVISIONAL_CHART_NAMES) {
          list.push({
            id: `chart:varga:${id}`,
            label: `Show ${label}`,
            group: "Divisional charts",
            keywords: ["varga", "divisional", id],
            queryOnly: true,
            run: () => {
              actions.current.setDivisionalChart(id);
              actions.current.selectView("divisional");
            },
          });
        }
      }
    }
    return list;
  }, [viewsKey, system, activeView, houseSystem]);
  useCommands("chart", chartCommands, 0);

  const rotated = useMemo(
    () => (chart ? rotateChart(chart.planets, lagnaHouse) : null),
    [chart, lagnaHouse],
  );
  const viewPlanets = rotated?.planets ?? [];
  const isRotated = lagnaHouse !== DEFAULT_LAGNA_HOUSE;

  const jaimini = chart?.jaimini ?? null;
  const jaiminiPlanets = useMemo(
    () => (chart && jaimini ? jaiminiDisplayPlanets(chart.planets, jaimini) : []),
    [chart, jaimini],
  );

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

  const ascSignIdx = rotated?.ascSignIndex;

  const outgoingAspects =
    chart && selectedHouse !== null
      ? aspectsCastFromHouse(
          viewPlanets.filter((p) => p.name !== "Ascendant"),
          selectedHouse,
          ascSignIdx,
        )
      : [];
  const incomingAspects =
    chart && selectedHouse !== null
      ? planetsAspectingHouse(
          viewPlanets.filter((p) => p.name !== "Ascendant"),
          selectedHouse,
          ascSignIdx,
        )
      : [];

  const houseAspects = aspectMode === "outgoing" ? outgoingAspects : incomingAspects;

  const houseAspectPairs = useMemo(
    () => aspectHousePairCounts(houseAspects, aspectMode),
    [houseAspects, aspectMode],
  );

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

  return (
    <div className="flex flex-col gap-6">
      <div
        className="sticky top-2 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/70 bg-surface/80 px-3 py-2 shadow-lg backdrop-blur-xl"
        data-testid="chart-toolbar"
      >
        <ChartViewMenu
          groups={navGroups}
          activeView={activeView}
          onViewChange={(view) => selectView(view as ChartView)}
        />

        <div className="flex flex-wrap items-center gap-3">
          <Tabs
            items={ASTROLOGY_SYSTEMS.map((option) => ({
              id: option.id,
              label: option.label,
              testId: `astrology-system-${option.id}`,
            }))}
            active={system}
            onChange={setSystem}
            ariaLabel="Astrology system"
            size="sm"
          />

          {system === "parashari" ? (
            <label className="flex items-center gap-2 text-xs font-medium text-foreground/70">
              Houses
              <select
                value={houseSystem}
                onChange={(event) =>
                  setHouseSystem(event.target.value as HouseSystem)
                }
                className="rounded-lg border border-border bg-surface/80 px-2 py-1.5 text-xs font-semibold text-foreground outline-none transition-colors focus:border-primary"
                data-testid="house-system-select"
              >
                <option value="P">Placidus</option>
                <option value="W">Whole Sign</option>
              </select>
            </label>
          ) : (
            <span
              className="text-xs text-foreground/60"
              title="Jaimini always uses Whole Sign houses"
              data-testid="jaimini-house-note"
            >
              Whole Sign houses
            </span>
          )}
        </div>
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
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] items-start">
              <GlassCard className="flex flex-col items-center justify-center p-6 md:p-8 bg-background/40 min-h-[580px] lg:min-h-[620px] relative group" contentClassName="w-full">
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
                      houseAspectPairs={houseAspectPairs}
                      aspectDirection={aspectMode}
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
                      houseAspectPairs={houseAspectPairs}
                      aspectDirection={aspectMode}
                    />
                  )}
                </div>
              </GlassCard>

              {renderHouseInspectorContent()}
            </div>
          )}
          
          {isView("divisional") && (
            <div className="flex flex-col gap-6">
              <label className="flex items-center gap-2 text-sm text-foreground/70">
                Divisional chart
                <select
                  value={divisionalChart}
                  onChange={(event) => setDivisionalChart(event.target.value)}
                  className="rounded-lg border border-border bg-surface/50 px-3 py-1.5 font-medium text-foreground outline-none backdrop-blur-sm transition-colors focus:border-primary"
                  data-testid="divisional-chart-select"
                >
                  {DIVISIONAL_CHART_NAMES.map(({ id, label }) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] items-start">
                <GlassCard className="flex flex-col items-center justify-center p-6 md:p-8 bg-background/40 min-h-[580px] lg:min-h-[620px] relative group" contentClassName="w-full">
                  <div className="flex w-full flex-wrap items-center justify-between gap-3 pb-4">
                    <span className="text-xs font-semibold uppercase tracking-wider text-foreground/60">
                      {DIVISIONAL_CHART_NAMES.find((c) => c.id === divisionalChart)?.label}
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsExpanded(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-border/80 bg-surface/90 px-3 py-1.5 text-xs font-semibold text-foreground/80 backdrop-blur-md transition-all hover:bg-surface hover:text-foreground hover:border-primary/60 shadow-sm"
                      title="Expand Chart (Fullscreen)"
                      aria-label="Expand Divisional Chart"
                      data-testid="expand-divisional-chart-button"
                    >
                      <svg className="w-4 h-4 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 3.75v4.5m0-4.5h4.5m-4.5 0L9 9M3.75 20.25v-4.5m0 4.5h4.5m-4.5 0L9 15M20.25 3.75h-4.5m4.5 0v4.5m0-4.5L15 9m5.25 11.25h-4.5m4.5 0v-4.5m0 4.5L15 15" />
                      </svg>
                      <span>Expand</span>
                    </button>
                  </div>

                  <div data-testid="divisional-chart-frame" className="w-full max-w-[540px] shrink-0 aspect-square flex items-center justify-center">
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
            <TransitChart natalChart={chart} kundliId={kundliId} houseSystem={houseSystem} />
          )}

          {isView("dasha") && (
            <GlassCard className="p-6">
               <DashaTimeline dashas={chart.dashas} />
            </GlassCard>
          )}
          
          {isView("saturn") && (
            <GlassCard className="p-6">
              <SaturnPeriods periods={chart.saturn_periods} />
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

          {system === "jaimini" && !jaimini && (
            <GlassCard className="p-6" data-testid="jaimini-unavailable">
              <p className="text-sm text-foreground/70">
                Jaimini data is not available for this chart yet. Reload the page to recompute it.
              </p>
            </GlassCard>
          )}

          {jaimini && isView("jaiminiChart") && (
            <JaiminiOverview jaimini={jaimini} planets={jaiminiPlanets} />
          )}

          {jaimini && isView("jaiminiKarakas") && (
            <GlassCard className="p-6">
              <KarakaTable jaimini={jaimini} />
            </GlassCard>
          )}

          {jaimini && isView("jaiminiPadas") && (
            <GlassCard className="p-6">
              <ArudhaPadas jaimini={jaimini} planets={jaiminiPlanets} />
            </GlassCard>
          )}

          {jaimini && isView("jaiminiDasha") && (
            <GlassCard className="p-6">
              <CharaDashaView chara={jaimini.chara_dasha} />
            </GlassCard>
          )}

          {jaimini && isView("jaiminiReading") && <JaiminiReading reading={jaiminiReading} />}

          {system === "parashari" && (
            <div className="flex flex-col gap-4">
              <button
                type="button"
                onClick={() => setShowPlanets((shown) => !shown)}
                aria-expanded={showPlanets}
                data-testid="planets-toggle"
                className="flex items-center justify-between rounded-xl border border-border/70 bg-surface/60 px-4 py-3 text-sm font-medium text-foreground transition-colors hover:border-primary/60"
              >
                <span>Planet details</span>
                <span className="text-xs text-foreground/60">{showPlanets ? "Hide" : "Show"}</span>
              </button>
              {showPlanets && <PlanetTable planets={chart.planets} />}
            </div>
          )}

          {/* Fullscreen Expand Modal */}
          <ChartExpandModal
            isOpen={isExpanded}
            onClose={() => setIsExpanded(false)}
            title={
              isView("north")
                ? "North Indian Birth Chart"
                : isView("south")
                ? "South Indian Birth Chart"
                : `Divisional Chart — ${DIVISIONAL_CHART_NAMES.find((c) => c.id === divisionalChart)?.label ?? divisionalChart}`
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
                houseAspectPairs={houseAspectPairs}
                aspectDirection={aspectMode}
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
                houseAspectPairs={houseAspectPairs}
                aspectDirection={aspectMode}
              />
            )}
            {isView("divisional") && (
              <NorthIndianChart
                planets={divisionalChartPlanets(chart.divisional_charts[divisionalChart]) ?? chart.planets}
              />
            )}
          </ChartExpandModal>
        </div>
      )}
    </div>
  );
}
