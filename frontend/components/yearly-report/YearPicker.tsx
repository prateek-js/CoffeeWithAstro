"use client";

import type { ReportFraming } from "@/lib/yearly-report";
import { framingLabel } from "@/lib/yearly-report";

/**
 * Year picker for the Yearly Report (plan YR-10): a large readable year
 * flanked by step buttons, with the framing ("Looking back" / "This year" /
 * "Looking ahead") as a small badge under it. Keyboard-accessible via
 * prev/next buttons; the full year list remains available in a native
 * select (visually hidden) for assistive tech and quick jumps.
 */

export interface YearPickerProps {
  value: number;
  min: number;
  max: number;
  onChange: (year: number) => void;
  disabled?: boolean;
}

export function YearPicker({ value, min, max, onChange, disabled = false }: YearPickerProps) {
  const clamp = (year: number) => Math.min(Math.max(year, min), max);
  const nowYear = new Date().getFullYear();

  const framingFor = (year: number): ReportFraming =>
    year < nowYear ? "past" : year > nowYear ? "future" : "current";

  const framing = framingFor(value);

  const stepButtonClasses =
    "inline-flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-surface text-lg font-medium text-foreground/80 transition-colors hover:border-primary/60 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-border";

  return (
    <div
      className="flex items-center gap-3"
      data-spec-id="yearly-report-year-picker"
      data-spec-label="Year picker"
    >
      <button
        type="button"
        onClick={() => onChange(clamp(value - 1))}
        disabled={disabled || value <= min}
        aria-label="Previous year"
        className={stepButtonClasses}
        data-testid="yearly-report-year-down"
      >
        ‹
      </button>

      <div className="relative flex w-28 flex-col items-center gap-1">
        {/* Native select kept for accessibility and quick jumps; visually
            overlaid so the big year remains the visible control. Clicking
            the year opens the list. */}
        <select
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(clamp(Number(event.target.value)))}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
          aria-label="Report year"
          data-testid="yearly-report-year-select"
        >
          {Array.from({ length: Math.max(max - min + 1, 0) }, (_, index) => max - index).map(
            (yearOption) => (
              <option key={yearOption} value={yearOption}>
                {yearOption}
              </option>
            ),
          )}
        </select>
        <span
          aria-hidden="true"
          className={`pointer-events-none font-serif text-3xl font-semibold tabular-nums leading-none transition-opacity ${
            disabled ? "opacity-50" : ""
          }`}
          data-testid="yearly-report-year-value"
        >
          {value}
        </span>
        <span
          className={`pointer-events-none rounded-full px-2 py-0.5 text-[11px] font-medium tracking-wide ${
            framing === "past"
              ? "bg-surface-muted text-foreground/70"
              : framing === "future"
                ? "bg-accent/15 text-accent"
                : "bg-primary/15 text-primary"
          }`}
          data-testid="yearly-report-year-framing"
        >
          {framingLabel(framing)}
        </span>
      </div>

      <button
        type="button"
        onClick={() => onChange(clamp(value + 1))}
        disabled={disabled || value >= max}
        aria-label="Next year"
        className={stepButtonClasses}
        data-testid="yearly-report-year-up"
      >
        ›
      </button>
    </div>
  );
}
