"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";

import {
  FamilyChartCard,
  type FamilyChartStyle,
  type FamilyKundli,
} from "@/components/family/FamilyChartCard";
import { FamilyMemberMenu } from "@/components/family/FamilyMemberMenu";
import { useCommands } from "@/components/command/CommandProvider";
import { GlassCard } from "@/components/ui/GlassCard";
import { Tabs } from "@/components/ui/Tabs";
import { useFamilySelection } from "@/hooks/useFamilySelection";
import type { Command } from "@/lib/command-palette";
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

const MIXED = "mixed";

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

  // Palette commands. Handlers go through a ref so the list re-registers only
  // when something it shows changes.
  const actions = useRef({ toggle, setChartStyle, chooseSharedVarga });
  useEffect(() => {
    actions.current = { toggle, setChartStyle, chooseSharedVarga };
  });
  const memberKey = kundlis.map((kundli) => `${kundli.id}\u0001${kundli.name}`).join("\u0002");
  const selectionKey = selection.join("|");
  const familyCommands = useMemo<Command[]>(() => {
    const picked = selectionKey === "" ? [] : selectionKey.split("|");
    const list: Command[] = [];
    for (const entry of memberKey === "" ? [] : memberKey.split("\u0002")) {
      const [id, name] = entry.split("\u0001");
      const selected = picked.includes(id);
      if (!selected && picked.length >= MAX_FAMILY_MEMBERS) continue;
      list.push({
        id: `family:member:${id}`,
        label: selected ? `Remove ${name} from comparison` : `Add ${name} to comparison`,
        group: "Family",
        keywords: [name, "member", "compare"],
        run: () => actions.current.toggle(id),
      });
    }
    for (const option of STYLE_OPTIONS) {
      list.push({
        id: `family:style:${option.id}`,
        label: `Show ${option.label} charts`,
        group: "Family",
        active: chartStyle === option.id,
        keywords: ["style", "layout"],
        run: () => actions.current.setChartStyle(option.id),
      });
    }
    for (const { id, label } of DIVISIONAL_CHART_NAMES) {
      list.push({
        id: `family:varga:${id}`,
        label: `Show everyone as ${label}`,
        group: "Family",
        active: allVarga === id,
        queryOnly: true,
        keywords: ["varga", "divisional", id, "all"],
        run: () => actions.current.chooseSharedVarga(id),
      });
    }
    return list;
  }, [memberKey, selectionKey, chartStyle, allVarga]);
  useCommands("family", familyCommands, 0);

  return (
    <div className="flex flex-col gap-6">
      <div
        className="sticky top-2 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/70 bg-surface/80 px-3 py-2 shadow-lg backdrop-blur-xl"
        data-testid="family-toolbar"
      >
        <FamilyMemberMenu kundlis={kundlis} selection={selection} onToggle={toggle} />

        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-xs font-medium text-foreground/70">
            Show all as
            <select
              value={allVarga ?? MIXED}
              onChange={(event) => chooseSharedVarga(event.target.value)}
              className="rounded-lg border border-border bg-surface/80 px-2 py-1.5 text-xs font-semibold text-foreground outline-none transition-colors focus:border-primary"
              data-testid="family-shared-varga"
            >
              {allVarga === null && (
                <option value={MIXED} disabled>
                  Mixed
                </option>
              )}
              {DIVISIONAL_CHART_NAMES.map(({ id, label }) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <Tabs
            items={STYLE_OPTIONS}
            active={chartStyle}
            onChange={setChartStyle}
            ariaLabel="Chart style"
            size="sm"
          />
        </div>
      </div>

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
