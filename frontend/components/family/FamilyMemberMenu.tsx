"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import type { FamilyKundli } from "@/components/family/FamilyChartCard";
import { MAX_FAMILY_MEMBERS } from "@/lib/family-charts";

export interface FamilyMemberMenuProps {
  kundlis: FamilyKundli[];
  selection: string[];
  onToggle: (id: string) => void;
}

/**
 * One button ("Members 3 of 4") that drops down every saved chart as a
 * checklist. Stays open while ticking so several members can be changed in
 * one go; once the limit is reached the unticked ones are disabled.
 */
export function FamilyMemberMenu({ kundlis, selection, onToggle }: FamilyMemberMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const atLimit = selection.length >= MAX_FAMILY_MEMBERS;

  useEffect(() => {
    if (!open) return;
    rootRef.current?.querySelector<HTMLElement>('[role="menuitemcheckbox"]:not([disabled])')?.focus();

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
      rootRef.current?.querySelectorAll<HTMLElement>('[role="menuitemcheckbox"]:not([disabled])') ?? [],
    );
    if (items.length === 0) return;
    const current = items.indexOf(document.activeElement as HTMLElement);
    const step = event.key === "ArrowDown" ? 1 : -1;
    items[(current + step + items.length) % items.length]?.focus();
  }

  return (
    <div ref={rootRef} className="relative" data-testid="family-member-menu">
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        data-testid="family-members-button"
        className="flex items-center gap-2 rounded-xl border border-border bg-surface/80 px-3.5 py-2 text-sm font-semibold text-foreground transition-colors hover:border-primary/60"
      >
        <span className="text-xs font-medium uppercase tracking-wider text-foreground/50">Members</span>
        <span aria-hidden className="h-4 w-px bg-border" />
        <span data-testid="family-count">
          {selection.length} of {MAX_FAMILY_MEMBERS}
        </span>
        <svg className={`h-3.5 w-3.5 text-foreground/60 transition-transform ${open ? "rotate-180" : ""}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden>
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Family members"
          onKeyDown={onMenuKeyDown}
          className="absolute left-0 top-full z-30 mt-2 w-72 rounded-xl border border-border bg-background p-1.5 shadow-2xl"
        >
          <div className="max-h-72 overflow-y-auto">
            {kundlis.map((kundli) => {
              const selected = selection.includes(kundli.id);
              const blocked = !selected && atLimit;
              return (
                <button
                  key={kundli.id}
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={selected}
                  disabled={blocked}
                  title={blocked ? `Remove a member first (max ${MAX_FAMILY_MEMBERS})` : undefined}
                  onClick={() => onToggle(kundli.id)}
                  data-testid={`family-member-${kundli.id}`}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                    selected ? "bg-primary/15 font-semibold text-foreground" : "text-foreground/80 hover:bg-surface-muted"
                  }`}
                >
                  <span
                    aria-hidden
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[10px] ${
                      selected ? "border-primary bg-primary text-white" : "border-border"
                    }`}
                  >
                    {selected ? "✓" : ""}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{kundli.name}</span>
                </button>
              );
            })}
          </div>
          <Link
            href="/dashboard/kundlis/new"
            className="mt-1 flex items-center rounded-lg border-t border-border/60 px-3 py-2 text-sm text-foreground/70 transition-colors hover:text-foreground"
          >
            + Add a chart
          </Link>
        </div>
      )}
    </div>
  );
}
