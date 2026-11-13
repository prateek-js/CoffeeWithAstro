"use client";

import { Button } from "@/components/ui/Button";
import type { ReportFraming } from "@/lib/yearly-report";
import { framingLabel } from "@/lib/yearly-report";

/**
 * Year picker for the Yearly Report (plan YR-10): stepper + select within
 * [min, max], defaulting to the current year. Past years read "Looking
 * back", future ones "Looking ahead"; disabled while a report generates.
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

  return (
    <div
      className="inline-flex items-center gap-1 rounded-xl border border-border bg-surface p-1 shadow-sm"
      data-spec-id="yearly-report-year-picker"
      data-spec-label="Year picker"
    >
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => onChange(clamp(value - 1))}
        disabled={disabled || value <= min}
        aria-label="Previous year"
        className="h-9 w-9 border-transparent bg-transparent hover:bg-surface-muted"
        data-testid="yearly-report-year-down"
      >
        −
      </Button>

      <label className="flex items-center">
        <span className="sr-only">Report year</span>
        <select
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(clamp(Number(event.target.value)))}
          className="h-9 rounded-lg bg-surface-muted/70 px-3 font-serif text-base font-semibold tabular-nums text-foreground outline-none transition-colors hover:bg-surface-muted focus:ring-2 focus:ring-accent"
          data-testid="yearly-report-year-select"
        >
          {Array.from({ length: Math.max(max - min + 1, 0) }, (_, index) => max - index).map((year) => (
            <option key={year} value={year} className="bg-surface text-foreground">
              {year} — {framingLabel(framingFor(year))}
            </option>
          ))}
        </select>
      </label>

      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => onChange(clamp(value + 1))}
        disabled={disabled || value >= max}
        aria-label="Next year"
        className="h-9 w-9 border-transparent bg-transparent hover:bg-surface-muted"
        data-testid="yearly-report-year-up"
      >
        +
      </Button>
    </div>
  );
}
