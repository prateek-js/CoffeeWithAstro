"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

export interface ChartNavView {
  id: string;
  label: ReactNode;
}

export interface ChartNavGroup {
  id: string;
  label: string;
  views: ChartNavView[];
}

export interface ChartViewMenuProps {
  groups: ChartNavGroup[];
  activeView: string;
  onViewChange: (viewId: string) => void;
}

/**
 * One button that names the open view and drops down every view, grouped
 * into sections (Charts / Timing / Analysis). Replaces the old two-row tab
 * strip: only the current view is on screen until the menu is opened.
 */
export function ChartViewMenu({ groups, activeView, onViewChange }: ChartViewMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const activeGroup = groups.find((group) => group.views.some((view) => view.id === activeView));
  const activeLabel = activeGroup?.views.find((view) => view.id === activeView)?.label;

  useEffect(() => {
    if (!open) return;
    rootRef.current
      ?.querySelector<HTMLElement>('[role="menuitemradio"][aria-checked="true"]')
      ?.focus();

    function onPointerDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open]);

  function onMenuKeyDown(event: React.KeyboardEvent) {
    if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
      return;
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const items = Array.from(
      rootRef.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? [],
    );
    const current = items.indexOf(document.activeElement as HTMLElement);
    const step = event.key === "ArrowDown" ? 1 : -1;
    items[(current + step + items.length) % items.length]?.focus();
  }

  function choose(viewId: string) {
    setOpen(false);
    triggerRef.current?.focus();
    onViewChange(viewId);
  }

  return (
    <div ref={rootRef} className="relative" data-testid="chart-nav">
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        data-testid="chart-view-menu"
        className="flex items-center gap-2 rounded-xl border border-border bg-surface/80 px-3.5 py-2 text-sm font-semibold text-foreground transition-colors hover:border-primary/60"
      >
        {groups.length > 1 && activeGroup && (
          <>
            <span className="text-xs font-medium uppercase tracking-wider text-foreground/50" data-testid="chart-view-section">
              {activeGroup.label}
            </span>
            <span aria-hidden className="h-4 w-px bg-border" />
          </>
        )}
        <span data-testid="chart-view-current">{activeLabel}</span>
        <svg className={`h-3.5 w-3.5 text-foreground/60 transition-transform ${open ? "rotate-180" : ""}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden>
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Chart views"
          onKeyDown={onMenuKeyDown}
          className="absolute left-0 top-full z-30 mt-2 w-64 rounded-xl border border-border bg-background p-1.5 shadow-2xl"
        >
          {groups.map((group) => (
            <div key={group.id} role="group" aria-label={group.label}>
              {groups.length > 1 && (
                <p
                  className="px-3 pb-1 pt-2 text-[10px] font-bold uppercase tracking-widest text-foreground/40"
                  data-testid={`chart-section-${group.id}`}
                >
                  {group.label}
                </p>
              )}
              {group.views.map((view) => {
                const isActive = view.id === activeView;
                return (
                  <button
                    key={view.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={isActive}
                    data-testid={`chart-tab-${view.id}`}
                    onClick={() => choose(view.id)}
                    className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                      isActive ? "bg-primary/15 font-semibold text-foreground" : "text-foreground/80 hover:bg-surface-muted"
                    }`}
                  >
                    <span>{view.label}</span>
                    {isActive && <span aria-hidden className="text-primary">●</span>}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
