"use client";

import type { ReactNode } from "react";

import { Tabs } from "@/components/ui/Tabs";

export interface ChartNavView {
  id: string;
  label: ReactNode;
}

export interface ChartNavGroup {
  id: string;
  label: string;
  views: ChartNavView[];
}

export interface ChartNavProps {
  groups: ChartNavGroup[];
  activeGroup: string;
  activeView: string;
  onGroupChange: (groupId: string) => void;
  onViewChange: (viewId: string) => void;
}

/**
 * Two-level chart navigation: a pill control for the section (Charts / Timing
 * / Analysis) and, beside it, plain underlined tabs for the views inside the
 * active section. The pill control is hidden when there is only one section.
 */
export function ChartNav({
  groups,
  activeGroup,
  activeView,
  onGroupChange,
  onViewChange,
}: ChartNavProps) {
  const current = groups.find((group) => group.id === activeGroup) ?? groups[0];

  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2" data-testid="chart-nav">
      {groups.length > 1 && (
        <>
          <Tabs
            items={groups.map((group) => ({
              id: group.id,
              label: group.label,
              testId: `chart-group-${group.id}`,
            }))}
            active={current.id}
            onChange={onGroupChange}
            ariaLabel="Chart sections"
            size="sm"
          />
          <span aria-hidden className="hidden h-5 w-px bg-border sm:block" />
        </>
      )}

      <div
        role="tablist"
        aria-label={`${current.label} views`}
        className="flex min-w-0 items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {current.views.map((view) => {
          const isActive = view.id === activeView;
          return (
            <button
              key={view.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              data-testid={`chart-tab-${view.id}`}
              onClick={() => onViewChange(view.id)}
              className={`whitespace-nowrap border-b-2 px-3 py-1.5 text-sm font-medium transition-colors ${
                isActive
                  ? "border-primary text-foreground"
                  : "border-transparent text-foreground/60 hover:border-border hover:text-foreground"
              }`}
            >
              {view.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
