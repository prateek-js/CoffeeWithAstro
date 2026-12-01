"use client";

import { useEffect, useRef, useState, type JSX } from "react";

import { addMonthsClamped } from "@/lib/live-sky";

/**
 * The slider's three marked stops. Their labels are relative to the base
 * instant — the last value the section showed while live — so the dates are
 * computed with `addMonthsClamped` from that base (month ends clamp, they
 * never roll over twice), never from the currently scrubbed value.
 */
const STOPS = [
  { offsetMonths: 0, label: "Today" },
  { offsetMonths: 1, label: "+1 month" },
  { offsetMonths: 12, label: "+1 year" },
] as const;

export function SkyScrubber(props: {
  value: Date;
  isLive: boolean;
  onChange(date: Date): void;
  onBackToToday(): void;
}): JSX.Element {
  const { value, isLive, onChange, onBackToToday } = props;

  // The base instant the stops are measured from. While live it tracks the
  // wall clock (updated in an effect, not during render); once scrubbed it
  // freezes, so dragging +1 month -> +1 year still yields base + 12 months,
  // matching the printed stop labels.
  const baseRef = useRef(value);
  useEffect(() => {
    if (isLive) {
      baseRef.current = value;
    }
  }, [isLive, value]);

  // The thumb stays where the visitor dragged it while scrubbed and springs
  // back to Today when the section returns to live (button or stop 0).
  const [stopIndex, setStopIndex] = useState(0);
  useEffect(() => {
    if (isLive) {
      setStopIndex(0);
    }
  }, [isLive]);

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const index = Number(event.target.value);
    const stop = STOPS[index];
    if (!stop) return;
    setStopIndex(index);
    if (stop.offsetMonths === 0) {
      // Dragging back to the Today stop means the same thing as the button:
      // clear the pin and resume the live refresh, so the thumb at "Today"
      // can never sit over scrubbed-era data.
      onBackToToday();
      return;
    }
    onChange(addMonthsClamped(baseRef.current, stop.offsetMonths));
  };

  return (
    <div
      data-testid="sky-scrubber"
      className="flex flex-col gap-2 rounded-2xl border border-border/70 bg-surface/60 px-4 py-3"
    >
      <label
        htmlFor="sky-time-scrubber"
        className="text-[11px] font-semibold uppercase tracking-wider text-foreground/60"
      >
        Sky time
      </label>
      <input
        id="sky-time-scrubber"
        type="range"
        min={0}
        max={STOPS.length - 1}
        step={1}
        value={stopIndex}
        onChange={handleChange}
        aria-valuetext={STOPS[stopIndex].label}
        className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-surface-muted accent-primary"
      />
      <div className="flex items-center justify-between gap-4">
        <div className="flex flex-1 items-center justify-between">
          {STOPS.map((stop, i) => (
            <span
              key={stop.label}
              data-testid="sky-scrub-stop"
              data-stop-index={i}
              className="text-xs font-medium text-foreground/60"
            >
              {stop.label}
            </span>
          ))}
        </div>
        {!isLive && (
          <button
            type="button"
            data-testid="sky-back-to-today"
            onClick={onBackToToday}
            className="shrink-0 rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary transition-colors hover:bg-primary/20"
          >
            Back to today
          </button>
        )}
      </div>
    </div>
  );
}
