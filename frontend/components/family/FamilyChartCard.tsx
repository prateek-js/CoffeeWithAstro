"use client";

import Link from "next/link";
import { useState } from "react";

import { ChartExpandModal } from "@/components/chart/ChartExpandModal";
import { NorthIndianChart } from "@/components/chart/NorthIndianChart";
import { PlanetTable } from "@/components/chart/PlanetTable";
import { SouthIndianChart } from "@/components/chart/SouthIndianChart";
import { CosmicBrewLoader } from "@/components/ui/CosmicBrewLoader";
import { GlassCard } from "@/components/ui/GlassCard";
import { useChart } from "@/hooks/useChart";
import { VargaPlanetTable } from "@/components/family/VargaPlanetTable";
import {
  DEFAULT_FAMILY_VARGA,
  familySigns,
  familyVargaPlanets,
  formatBirthDate,
  vargaLabel,
} from "@/lib/family-charts";
import { DIVISIONAL_CHART_NAMES } from "@/types/chart";

export interface FamilyKundli {
  id: string;
  name: string;
  /** ISO date string (UTC midnight). */
  dateOfBirth: string;
  timeOfBirth: string;
  placeOfBirth: string;
}

export type FamilyChartStyle = "north" | "south";

export interface FamilyChartCardProps {
  kundli: FamilyKundli;
  varga: string;
  onVargaChange: (varga: string) => void;
  chartStyle: FamilyChartStyle;
  onRemove: () => void;
}

const SELECT_CLASS =
  "rounded-lg border border-border bg-surface/80 px-2 py-1.5 text-xs font-semibold text-foreground outline-none transition-colors focus:border-primary";

export function FamilyChartCard({ kundli, varga, onVargaChange, chartStyle, onRemove }: FamilyChartCardProps) {
  const { chart, loading, error } = useChart(kundli.id);
  const [analysing, setAnalysing] = useState(false);

  const planets = chart ? familyVargaPlanets(chart, varga) : null;
  const signs = planets ? familySigns(planets) : null;
  const Chart = chartStyle === "south" ? SouthIndianChart : NorthIndianChart;

  const vargaSelect = (testId: string) => (
    <label className="flex items-center gap-2 text-xs font-medium text-foreground/70">
      Chart
      <select
        value={varga}
        onChange={(event) => onVargaChange(event.target.value)}
        className={SELECT_CLASS}
        data-testid={testId}
      >
        {DIVISIONAL_CHART_NAMES.map(({ id, label }) => (
          <option key={id} value={id}>
            {label}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <GlassCard className="flex flex-col gap-4 !p-4 sm:!p-5" contentClassName="flex flex-col gap-4" data-testid={`family-card-${kundli.id}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate font-serif text-lg font-semibold text-foreground">{kundli.name}</h2>
          <p className="truncate text-xs text-foreground/60">
            {formatBirthDate(kundli.dateOfBirth)} · {kundli.timeOfBirth} · {kundli.placeOfBirth}
          </p>
        </div>
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${kundli.name} from comparison`}
          title="Remove from comparison"
          data-testid={`family-remove-${kundli.id}`}
          className="shrink-0 rounded-md border border-border bg-surface px-2 py-1 text-xs text-foreground/60 transition-colors hover:border-danger/50 hover:text-danger"
        >
          ✕
        </button>
      </div>

      <div className="flex aspect-square w-full items-center justify-center" data-testid={`family-chart-${kundli.id}`}>
        {loading && <CosmicBrewLoader title="Brewing chart..." subtitle={kundli.name} />}
        {!loading && error && <p className="text-center text-sm text-danger">{error}</p>}
        {!loading && !error && chart && !planets && (
          <p className="text-center text-sm text-foreground/60">{vargaLabel(varga)} is not available for this chart.</p>
        )}
        {!loading && !error && planets && <Chart planets={planets} />}
      </div>

      {signs && (
        <dl className="grid grid-cols-3 gap-2 text-center text-xs" data-testid={`family-signs-${kundli.id}`}>
          {(
            [
              ["Lagna", signs.lagna],
              ["Moon", signs.moon],
              ["Sun", signs.sun],
            ] as const
          ).map(([label, sign]) => (
            <div key={label} className="rounded-lg border border-border/50 bg-surface/40 px-2 py-1.5">
              <dt className="uppercase tracking-wider text-foreground/50">{label}</dt>
              <dd className="font-medium text-foreground">{sign ?? "-"}</dd>
            </div>
          ))}
        </dl>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        {vargaSelect(`family-varga-${kundli.id}`)}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setAnalysing(true)}
            disabled={!planets}
            data-testid={`family-analyse-${kundli.id}`}
            className="rounded-lg border border-primary/50 bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary transition-colors hover:bg-primary/20 disabled:opacity-50"
          >
            Analyse
          </button>
          <Link
            href={`/dashboard/kundlis/${kundli.id}/chart`}
            className="rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-foreground/80 transition-colors hover:border-primary/60 hover:text-foreground"
          >
            Full chart
          </Link>
        </div>
      </div>

      {planets && (
        <ChartExpandModal
          isOpen={analysing}
          onClose={() => setAnalysing(false)}
          title={`${kundli.name} — ${vargaLabel(varga)}`}
          subtitle={`${formatBirthDate(kundli.dateOfBirth)} · ${kundli.placeOfBirth}`}
          controls={vargaSelect(`family-modal-varga-${kundli.id}`)}
          inspector={
            varga === DEFAULT_FAMILY_VARGA ? (
              <PlanetTable planets={planets} />
            ) : (
              <VargaPlanetTable planets={planets} title={`${vargaLabel(varga)} placements`} />
            )
          }
        >
          <Chart planets={planets} />
        </ChartExpandModal>
      )}
    </GlassCard>
  );
}
