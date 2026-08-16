"use client";

import { useState } from "react";

import { DashaTimeline } from "@/components/chart/DashaTimeline";
import { KPTable } from "@/components/chart/KPTable";
import { NorthIndianChart } from "@/components/chart/NorthIndianChart";
import { PlanetTable } from "@/components/chart/PlanetTable";
import { SouthIndianChart } from "@/components/chart/SouthIndianChart";
import { useChart } from "@/hooks/useChart";
import type { HouseSystem } from "@/types/chart";

type ChartView = "north" | "south" | "dasha" | "kp";

const CHART_VIEWS: { id: ChartView; label: string }[] = [
  { id: "north", label: "North Indian" },
  { id: "south", label: "South Indian" },
  { id: "dasha", label: "Dasha" },
  { id: "kp", label: "KP" },
];

/**
 * Client-side orchestrator for the chart display page: owns the `useChart`
 * data fetch (via `kundliId`), the house-system selector (which re-fetches
 * through `useChart`'s own `setHouseSystem`), and the North/South/Dasha/KP
 * tab-switching state (purely local — switching tabs never re-fetches,
 * satisfying the plan's "toggling between views does not trigger a network
 * request" acceptance criterion). The planet table is always rendered
 * beneath whichever tab is active.
 */
export interface ChartTabsProps {
  kundliId: string;
}

export function ChartTabs({ kundliId }: ChartTabsProps) {
  const { chart, loading, error, houseSystem, setHouseSystem } =
    useChart(kundliId);
  const [activeView, setActiveView] = useState<ChartView>("north");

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
              className={
                activeView === view.id
                  ? "rounded bg-foreground px-3 py-1.5 text-sm font-medium text-background"
                  : "rounded border border-black/15 px-3 py-1.5 text-sm font-medium dark:border-white/20"
              }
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
            className="rounded border border-black/15 px-2 py-1 dark:border-white/20"
            data-testid="house-system-select"
          >
            <option value="P">Placidus</option>
            <option value="W">Whole Sign</option>
          </select>
        </label>
      </div>

      {loading && <p className="text-sm text-foreground/70">Loading chart…</p>}
      {error && <p className="text-sm text-red-600">{error}</p>}

      {chart && !loading && !error && (
        <div className="flex flex-col gap-6">
          {(activeView === "north" || activeView === "south") && (
            <div className="aspect-square max-w-md">
              {activeView === "north" && (
                <NorthIndianChart planets={chart.planets} />
              )}
              {activeView === "south" && (
                <SouthIndianChart planets={chart.planets} />
              )}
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
