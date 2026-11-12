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
    <div className="flex items-center gap-2" data-spec-id="yearly-report-year-picker" data-spec-label="Year picker">
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => onChange(clamp(value - 1))}
        disabled={disabled || value <= min}
        aria-label="Previous year"
        data-testid="yearly-report-year-down"
      >
        −
      </Button>

      <label className="flex flex-col items-center gap-1">
        <span className="sr-only">Report year</span>
        <select
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(clamp(Number(event.target.value)))}
          className="rounded-lg border border-black/10 bg-background px-3 py-2 font-serif text-lg font-semibold outline-none focus:ring-2 focus:ring-accent dark:border-white/15"
          data-testid="yearly-report-year-select"
        >
          {Array.from({ length: Math.max(max - min + 1, 0) }, (_, index) => max - index).map((year) => (
            <option key={year} value={year}>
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
        data-testid="yearly-report-year-up"
      >
        +
      </Button>
    </div>
  );
}
