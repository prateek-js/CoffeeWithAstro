"use client";

import { useState } from "react";

import { GlassCard } from "@/components/ui/GlassCard";
import { Tabs } from "@/components/ui/Tabs";
import { isPlanetCombust, isPlanetRetrograde } from "@/lib/planet-status";
import type { ChartPlanet } from "@/types/chart";

export interface PlanetTableProps {
  planets: ChartPlanet[];
}

type PlanetView = "compact" | "cards";

const CLASSICAL_GRAHAS = new Set([
  "Sun",
  "Moon",
  "Mars",
  "Mercury",
  "Jupiter",
  "Venus",
  "Saturn",
  "Rahu",
  "Ketu",
]);

const VIEW_OPTIONS: { id: PlanetView; label: string; testId: string }[] = [
  { id: "compact", label: "Compact", testId: "planet-view-compact" },
  { id: "cards", label: "Cards", testId: "planet-view-cards" },
];

export function PlanetTable({ planets }: PlanetTableProps) {
  const [view, setView] = useState<PlanetView>("compact");
  const [showOuter, setShowOuter] = useState(false);

  const ascendant = planets.filter((planet) => planet.name === "Ascendant");
  const grahas = planets.filter((planet) => CLASSICAL_GRAHAS.has(planet.name));
  const outerPlanets = planets.filter(
    (planet) => planet.name !== "Ascendant" && !CLASSICAL_GRAHAS.has(planet.name),
  );

  const getDignityBadge = (dignity?: string) => {
    if (!dignity || dignity === "neutral") return null;
    
    let colorClasses = "";
    switch (dignity) {
      case "exalted":
        colorClasses = "bg-success/20 text-success border-success/30";
        break;
      case "debilitated":
        colorClasses = "bg-danger/20 text-danger border-danger/30";
        break;
      case "moolatrikona":
        colorClasses = "bg-primary/20 text-primary border-primary/30";
        break;
      case "own":
        colorClasses = "bg-accent/20 text-accent border-accent/30";
        break;
      default:
        return null;
    }
    
    return (
      <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${colorClasses}`}>
        {dignity}
      </span>
    );
  };

  const getKarakaBadge = (charaKaraka?: string | null) => {
    if (!charaKaraka) return null;

    const colorClasses =
      charaKaraka === "Atmakaraka"
        ? "bg-warning/20 text-warning border-warning/30"
        : "bg-accent/20 text-accent border-accent/30";
    const label = charaKaraka === "Atmakaraka" ? "AK" : "AmK";

    return (
      <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${colorClasses}`}>
        {label}
      </span>
    );
  };

  const renderBadges = (planet: ChartPlanet) => (
    <>
      {isPlanetRetrograde(planet) && (
        <span className="inline-flex items-center rounded-full bg-danger/10 border border-danger/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-danger">
          Retrograde
        </span>
      )}
      {isPlanetCombust(planet, planets) && (
        <span className="inline-flex items-center rounded-full bg-red-500/15 border border-red-500/30 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-red-500 dark:text-red-400">
          Combust
        </span>
      )}
      {getKarakaBadge(planet.chara_karaka)}
      {getDignityBadge(planet.dignity)}
    </>
  );

  const renderCompactRow = (planet: ChartPlanet) => (
    <tr
      key={planet.name}
      data-testid={`planet-row-${planet.name}`}
      className="border-t border-border/40"
    >
      <th scope="row" className="py-2 pr-3 text-left font-serif text-sm font-medium text-primary whitespace-nowrap">
        {planet.name}
      </th>
      <td className="py-2 pr-3 whitespace-nowrap">{planet.sign_name}</td>
      <td className="py-2 pr-3 font-mono whitespace-nowrap">{planet.degree_in_sign.toFixed(2)}°</td>
      <td className="py-2 pr-3 whitespace-nowrap">
        {planet.nakshatra_name} <span className="text-foreground/50">· pada {planet.pada}</span>
      </td>
      <td className="py-2">
        <div className="flex flex-wrap items-center gap-1.5">{renderBadges(planet)}</div>
      </td>
    </tr>
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-serif text-xl font-medium tracking-tight">Planetary Positions</h2>
        <Tabs
          items={VIEW_OPTIONS}
          active={view}
          onChange={setView}
          ariaLabel="Planetary positions layout"
          size="sm"
        />
      </div>

      {view === "compact" ? (
        <GlassCard className="!p-4" data-testid="planet-compact-card">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wider text-foreground/50">
                  <th scope="col" className="pb-2 pr-3 font-medium">Planet</th>
                  <th scope="col" className="pb-2 pr-3 font-medium">Sign</th>
                  <th scope="col" className="pb-2 pr-3 font-medium">Degree</th>
                  <th scope="col" className="pb-2 pr-3 font-medium">Nakshatra</th>
                  <th scope="col" className="pb-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {ascendant.map(renderCompactRow)}
                {grahas.map(renderCompactRow)}
                {showOuter && outerPlanets.map(renderCompactRow)}
              </tbody>
            </table>
          </div>

          {outerPlanets.length > 0 && (
            <button
              type="button"
              onClick={() => setShowOuter((open) => !open)}
              aria-expanded={showOuter}
              data-testid="planet-outer-toggle"
              className="mt-3 inline-flex items-center gap-1.5 border-t border-border/40 pt-3 text-xs font-semibold text-foreground/70 transition-colors hover:text-foreground"
            >
              <span aria-hidden="true">{showOuter ? "▾" : "▸"}</span>
              Outer planets ({outerPlanets.map((planet) => planet.name).join(", ")})
            </button>
          )}
        </GlassCard>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {planets.map((planet) => (
            <GlassCard key={planet.name} className="flex flex-col gap-3 !p-4">
              <div className="flex items-center justify-between">
                <span className="font-serif text-lg font-medium text-primary">
                  {planet.name}
                </span>
                <div className="flex items-center gap-2">{renderBadges(planet)}</div>
              </div>

              <div className="grid grid-cols-2 gap-y-2 text-sm">
                <div className="flex flex-col">
                  <span className="text-xs text-foreground/50 uppercase tracking-wider">Sign</span>
                  <span className="font-medium">{planet.sign_name}</span>
                </div>
                <div className="flex flex-col">
                  <span className="text-xs text-foreground/50 uppercase tracking-wider">Degree</span>
                  <span className="font-medium">{planet.degree_in_sign.toFixed(2)}°</span>
                </div>
                <div className="flex flex-col">
                  <span className="text-xs text-foreground/50 uppercase tracking-wider">Nakshatra</span>
                  <span className="font-medium">{planet.nakshatra_name}</span>
                </div>
                <div className="flex flex-col">
                  <span className="text-xs text-foreground/50 uppercase tracking-wider">Pada</span>
                  <span className="font-medium">{planet.pada}</span>
                </div>
              </div>
            </GlassCard>
          ))}
        </div>
      )}
    </div>
  );
}
