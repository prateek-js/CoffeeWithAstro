"use client";

import Link from "next/link";
import { useState } from "react";

import {
  FamilyChartCard,
  type FamilyChartStyle,
  type FamilyKundli,
} from "@/components/family/FamilyChartCard";
import { GlassCard } from "@/components/ui/GlassCard";
import { Tabs } from "@/components/ui/Tabs";
import { useFamilySelection } from "@/hooks/useFamilySelection";
import { DEFAULT_FAMILY_VARGA, MAX_FAMILY_MEMBERS } from "@/lib/family-charts";
import { DIVISIONAL_CHART_NAMES } from "@/types/chart";

export interface FamilyChartsProps {
  kundlis: FamilyKundli[];
  activeId: string | null;
}

const STYLE_OPTIONS: { id: FamilyChartStyle; label: string; testId: string }[] = [
  { id: "north", label: "North Indian", testId: "family-style-north" },
  { id: "south", label: "South Indian", testId: "family-style-south" },
];

export function FamilyCharts({ kundlis, activeId }: FamilyChartsProps) {
  const { selection, toggle } = useFamilySelection(
    kundlis.map((kundli) => kundli.id),
    activeId,
  );
  const [chartStyle, setChartStyle] = useState<FamilyChartStyle>("north");
  // The chart every member shows unless overridden on their own card.
  const [sharedVarga, setSharedVarga] = useState(DEFAULT_FAMILY_VARGA);
  const [overrides, setOverrides] = useState<Record<string, string>>({});

  const vargaFor = (id: string) => overrides[id] ?? sharedVarga;
  const allVarga =
    selection.length > 0 && selection.every((id) => vargaFor(id) === vargaFor(selection[0]))
      ? vargaFor(selection[0])
      : null;

  function chooseSharedVarga(varga: string) {
    setSharedVarga(varga);
    setOverrides({});
  }

  const members = selection
    .map((id) => kundlis.find((kundli) => kundli.id === id))
    .filter((kundli): kundli is FamilyKundli => kundli !== undefined);
  const atLimit = selection.length >= MAX_FAMILY_MEMBERS;

  return (
    <div className="flex flex-col gap-6">
      <GlassCard className="flex flex-col gap-5 !p-4 sm:!p-5" contentClassName="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-widest text-primary">Family members</h2>
            <span className="text-xs text-foreground/60" data-testid="family-count">
              {selection.length} of {MAX_FAMILY_MEMBERS} selected
            </span>
          </div>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Family members">
            {kundlis.map((kundli) => {
              const selected = selection.includes(kundli.id);
              const blocked = !selected && atLimit;
              return (
                <button
                  key={kundli.id}
                  type="button"
                  onClick={() => toggle(kundli.id)}
                  disabled={blocked}
                  aria-pressed={selected}
                  title={blocked ? `Remove a member first (max ${MAX_FAMILY_MEMBERS})` : undefined}
                  data-testid={`family-member-${kundli.id}`}
                  className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                    selected
                      ? "border-primary bg-primary text-white shadow-sm"
                      : "border-border bg-surface/70 text-foreground/80 hover:border-primary/60 hover:text-foreground"
                  }`}
                >
                  {kundli.name}
                </button>
              );
            })}
            <Link
              href="/dashboard/kundlis/new"
              className="rounded-full border border-dashed border-border px-3 py-1.5 text-xs font-semibold text-foreground/60 transition-colors hover:border-primary/60 hover:text-foreground"
            >
              + Add a chart
            </Link>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xs font-bold uppercase tracking-widest text-primary">Show every chart as</h2>
            <Tabs
              items={STYLE_OPTIONS}
              active={chartStyle}
              onChange={setChartStyle}
              ariaLabel="Chart style"
              size="sm"
            />
          </div>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Divisional chart for all members">
            {DIVISIONAL_CHART_NAMES.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                onClick={() => chooseSharedVarga(id)}
                aria-pressed={allVarga === id}
                title={label}
                data-testid={`family-shared-varga-${id}`}
                className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                  allVarga === id
                    ? "border-primary bg-primary text-white shadow-sm"
                    : "border-border bg-surface/70 text-foreground/70 hover:border-primary/60 hover:text-foreground"
                }`}
              >
                {id}
              </button>
            ))}
          </div>
          {allVarga === null && members.length > 0 && (
            <p className="text-xs text-foreground/50" data-testid="family-mixed-note">
              Members are showing different charts. Pick one above to line them all up.
            </p>
          )}
        </div>
      </GlassCard>

      {members.length === 0 ? (
        <GlassCard className="p-10 text-center" data-testid="family-empty">
          <p className="text-base font-semibold text-foreground">No family members selected</p>
          <p className="mt-1 text-sm text-foreground/60">
            {kundlis.length === 0
              ? "Save a few birth charts first, then compare them here."
              : `Pick up to ${MAX_FAMILY_MEMBERS} saved charts above to see them side by side.`}
          </p>
          {kundlis.length === 0 && (
            <Link
              href="/dashboard/kundlis/new"
              className="mt-4 inline-block rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white transition-all hover:bg-primary/90"
            >
              Create a chart
            </Link>
          )}
        </GlassCard>
      ) : (
        <div className="grid gap-5 md:grid-cols-2" data-testid="family-grid">
          {members.map((kundli) => (
            <FamilyChartCard
              key={kundli.id}
              kundli={kundli}
              varga={vargaFor(kundli.id)}
              onVargaChange={(varga) => setOverrides((previous) => ({ ...previous, [kundli.id]: varga }))}
              chartStyle={chartStyle}
              onRemove={() => toggle(kundli.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
