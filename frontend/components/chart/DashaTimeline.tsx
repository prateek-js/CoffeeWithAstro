"use client";

import { useState } from "react";

import type { DashaNode, DashaTree } from "@/types/chart";

export interface DashaTimelineProps {
  dashas: DashaTree;
  /** Heading for the top level. Defaults to the Vimshottari title. */
  title?: string;
  /** Names for each nesting level. Defaults to Mahadasha .. Pranadasha. */
  levelNames?: string[];
  /** Glyph per lord, overriding the planet glyphs (e.g. zodiac signs for Chara dasha). */
  symbols?: Record<string, string>;
}

const LEVEL_NAMES = [
  "Mahadasha",
  "Antardasha",
  "Pratyantardasha",
  "Sukshmadasha",
  "Pranadasha",
];

const PLANET_SYMBOLS: Record<string, string> = {
  Sun: "☉",
  Moon: "☽",
  Mars: "♂",
  Mercury: "☿",
  Jupiter: "♃",
  Venus: "♀",
  Saturn: "♄",
  Rahu: "☊",
  Ketu: "☋",
};

/**
 * Returns any child periods attached to a DashaNode regardless of nesting level.
 */
function getSubPeriods(node: DashaNode): DashaNode[] {
  if (node.antardashas && node.antardashas.length > 0) return node.antardashas;
  if (node.pratyantars && node.pratyantars.length > 0) return node.pratyantars;
  if (node.suksmas && node.suksmas.length > 0) return node.suksmas;
  if (node.pranas && node.pranas.length > 0) return node.pranas;
  return [];
}

/**
 * Formats an ISO date string (YYYY-MM-DD) into a clean, human-readable format.
 */
function formatDate(dateStr: string): string {
  if (!dateStr) return "";
  try {
    const parts = dateStr.slice(0, 10).split("-");
    if (parts.length === 3) {
      const year = parts[0];
      const monthIdx = parseInt(parts[1], 10) - 1;
      const day = parseInt(parts[2], 10);
      const months = [
        "Jan",
        "Feb",
        "Mar",
        "Apr",
        "May",
        "Jun",
        "Jul",
        "Aug",
        "Sep",
        "Oct",
        "Nov",
        "Dec",
      ];
      if (monthIdx >= 0 && monthIdx < 12 && !isNaN(day)) {
        return `${months[monthIdx]} ${day}, ${year}`;
      }
    }
    return dateStr;
  } catch {
    return dateStr;
  }
}

/**
 * Calculates human-readable duration between start and end dates.
 */
function formatDuration(startDateStr: string, endDateStr: string): string {
  try {
    const start = new Date(startDateStr);
    const end = new Date(endDateStr);
    const diffMs = end.getTime() - start.getTime();
    if (isNaN(diffMs) || diffMs <= 0) return "";
    const totalDays = Math.round(diffMs / (1000 * 60 * 60 * 24));
    if (totalDays >= 365) {
      const years = +(totalDays / 365.25).toFixed(1);
      return years % 1 === 0 ? `${years.toFixed(0)} yrs` : `${years} yrs`;
    }
    if (totalDays >= 30) {
      const months = +(totalDays / 30.4).toFixed(1);
      return months % 1 === 0 ? `${months.toFixed(0)} mos` : `${months} mos`;
    }
    return `${totalDays} days`;
  } catch {
    return "";
  }
}

/**
 * Returns true if today's local calendar date falls within the period.
 * The end date is exclusive: it is the day the next period begins.
 */
function isCurrentlyActive(startDateStr: string, endDateStr: string): boolean {
  if (!startDateStr || !endDateStr) return false;
  const now = new Date();
  const todayIso = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
  return todayIso >= startDateStr.slice(0, 10) && todayIso < endDateStr.slice(0, 10);
}

export function DashaTimeline({
  dashas,
  title = "Vimshottari Mahadashas",
  levelNames = LEVEL_NAMES,
  symbols = PLANET_SYMBOLS,
}: DashaTimelineProps) {
  // Navigation stack: empty array = top-level Mahadashas;
  // each entry represents a parent drilled into.
  const [navPath, setNavPath] = useState<DashaNode[]>([]);

  const currentLevelIndex = navPath.length;
  const currentLevelName =
    levelNames[Math.min(currentLevelIndex, levelNames.length - 1)];

  const currentList =
    currentLevelIndex === 0
      ? dashas?.dashas || []
      : getSubPeriods(navPath[navPath.length - 1]);

  const parentNode = currentLevelIndex > 0 ? navPath[navPath.length - 1] : null;

  const handleDrillDown = (node: DashaNode) => {
    const children = getSubPeriods(node);
    if (children.length > 0) {
      setNavPath((prev) => [...prev, node]);
    }
  };

  const handleBack = () => {
    setNavPath((prev) => prev.slice(0, -1));
  };

  const handleBreadcrumbClick = (targetIndex: number) => {
    if (targetIndex === -1) {
      setNavPath([]);
    } else {
      setNavPath((prev) => prev.slice(0, targetIndex + 1));
    }
  };

  return (
    <div className="flex flex-col gap-4 w-full" data-testid="dasha-timeline">
      {/* Header & Navigation Bar */}
      <div className="flex flex-col gap-3 border-b border-border/60 pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Breadcrumb path */}
          <nav
            aria-label="Dasha navigation"
            className="flex flex-wrap items-center gap-1.5 text-xs text-foreground/70"
          >
            <button
              type="button"
              onClick={() => handleBreadcrumbClick(-1)}
              className={`font-medium transition-colors hover:text-primary ${
                currentLevelIndex === 0
                  ? "text-primary font-semibold cursor-default"
                  : "underline underline-offset-2"
              }`}
              data-testid="dasha-breadcrumb-root"
            >
              Mahadashas
            </button>

            {navPath.map((item, idx) => {
              const isLast = idx === navPath.length - 1;
              return (
                <span key={`crumb-${item.lord}-${idx}`} className="flex items-center gap-1.5">
                  <span className="text-foreground/40">/</span>
                  <button
                    type="button"
                    onClick={() => handleBreadcrumbClick(idx)}
                    className={`font-medium transition-colors hover:text-primary ${
                      isLast
                        ? "text-primary font-semibold cursor-default"
                        : "underline underline-offset-2"
                    }`}
                    data-testid={`dasha-breadcrumb-${idx}`}
                  >
                    {item.lord}
                  </button>
                </span>
              );
            })}
          </nav>

          {/* Back button */}
          {currentLevelIndex > 0 && (
            <button
              type="button"
              onClick={handleBack}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border/80 bg-surface/80 px-3 py-1.5 text-xs font-medium text-foreground transition-all hover:bg-surface-muted hover:border-primary/60 hover:-translate-x-0.5 active:translate-x-0"
              data-testid="dasha-back-btn"
              aria-label="Go back to previous dasha level"
            >
              <svg
                className="w-3.5 h-3.5 text-primary"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M10 19l-7-7m0 0l7-7m-7 7h18"
                />
              </svg>
              <span>Back</span>
            </button>
          )}
        </div>

        {/* Section title & context info */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 text-sm">
          <div>
            <span className="font-serif font-medium text-base text-foreground">
              {currentLevelIndex === 0
                ? title
                : `${currentLevelName}s of ${parentNode?.lord}`}
            </span>
            {parentNode && (
              <span className="text-xs text-foreground/60 ml-2">
                ({formatDate(parentNode.start_date)} – {formatDate(parentNode.end_date)})
              </span>
            )}
          </div>
          <span className="text-xs text-foreground/50">
            {currentLevelIndex === 0
              ? "Select any Mahadasha to view its sub-periods"
              : `Showing ${currentList.length} sub-periods`}
          </span>
        </div>
      </div>

      {/* Single-column list */}
      <div className="flex flex-col gap-2.5 w-full">
        {currentList.length === 0 ? (
          <div className="p-8 text-center text-sm text-foreground/60 border border-dashed border-border/80 rounded-xl">
            No sub-periods found for this dasha.
          </div>
        ) : (
          currentList.map((item) => {
            const children = getSubPeriods(item);
            const hasChildren = children.length > 0;
            const active = isCurrentlyActive(item.start_date, item.end_date);
            const duration = formatDuration(item.start_date, item.end_date);
            const symbol = symbols[item.lord] || "✧";

            const rowTestId =
              currentLevelIndex === 0
                ? `mahadasha-row-${item.lord}${item.note ? `-${item.note.toLowerCase().replace(/\s+/g, "-")}` : ""}`
                : currentLevelIndex === 1 && parentNode
                ? `antardasha-row-${parentNode.lord}-${item.lord}`
                : `dasha-row-${item.lord}`;

            return (
              <div
                key={`${item.lord}-${item.start_date}`}
                role={hasChildren ? "button" : undefined}
                tabIndex={hasChildren ? 0 : undefined}
                onClick={() => hasChildren && handleDrillDown(item)}
                onKeyDown={(e) => {
                  if (hasChildren && (e.key === "Enter" || e.key === " ")) {
                    e.preventDefault();
                    handleDrillDown(item);
                  }
                }}
                className={`group relative flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 sm:p-4 rounded-xl border transition-all duration-200 ${
                  active
                    ? "border-primary/60 bg-primary/5 shadow-[0_0_20px_rgba(234,179,8,0.08)]"
                    : "border-border/70 bg-surface/50 hover:bg-surface/90 hover:border-primary/40 hover:shadow-sm"
                } ${hasChildren ? "cursor-pointer" : "cursor-default"}`}
                data-testid={rowTestId}
              >
                {/* Left: Lord details & Badge */}
                <div className="flex items-center gap-3">
                  <div
                    className={`h-9 w-9 rounded-full flex items-center justify-center font-serif text-lg transition-transform duration-200 ${
                      active
                        ? "bg-primary text-primary-foreground font-bold shadow-sm"
                        : "bg-primary/10 text-primary group-hover:scale-105 group-hover:bg-primary/20"
                    }`}
                  >
                    {symbol}
                  </div>

                  <div className="flex flex-col">
                    <div className="flex items-center gap-2">
                      <span className="font-serif text-base font-medium text-foreground group-hover:text-primary transition-colors">
                        {item.lord}
                      </span>
                      <span className="text-[11px] uppercase tracking-wider text-foreground/50">
                        {currentLevelName}
                      </span>
                      {item.note && (
                        <span
                          className="rounded-md border border-border/60 bg-surface-muted px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-foreground/60"
                          data-testid="dasha-row-note"
                        >
                          {item.note}
                        </span>
                      )}
                      {active && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-accent/20 border border-accent/40 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-accent">
                          <span className="h-1.5 w-1.5 rounded-full bg-accent animate-pulse" />
                          Active
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-foreground/60">
                      {formatDate(item.start_date)} – {formatDate(item.end_date)}
                    </span>
                  </div>
                </div>

                {/* Right: Duration & Drill-down affordance */}
                <div className="flex items-center justify-between sm:justify-end gap-3 pl-12 sm:pl-0">
                  {duration && (
                    <span className="inline-flex items-center rounded-md bg-surface-muted border border-border/50 px-2 py-0.5 text-xs text-foreground/70 font-mono">
                      {duration}
                    </span>
                  )}

                  {hasChildren ? (
                    <div className="flex items-center gap-1 text-xs font-medium text-primary/80 group-hover:text-primary transition-colors">
                      <span className="hidden sm:inline">
                        {children.length} sub-periods
                      </span>
                      <svg
                        className="w-4 h-4 transform group-hover:translate-x-0.5 transition-transform"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth={2}
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M9 5l7 7-7 7"
                        />
                      </svg>
                    </div>
                  ) : (
                    <span className="text-xs text-foreground/40 italic">
                      Terminal
                    </span>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
