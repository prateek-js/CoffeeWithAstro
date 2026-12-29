"use client";

import type { JSX } from "react";

import type { MoonCardView } from "@/lib/live-sky";

const MOON_RING_SIZE = 52;
const MOON_RING_RADIUS = 20;
const MOON_RING_CIRCUMFERENCE = 2 * Math.PI * MOON_RING_RADIUS;

export function formatSkyTime(date: Date): string {
  return new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function formatSkyDate(date: Date): string {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
  }).format(date);
}

export function MoonCard(props: {
  moon: MoonCardView;
  isSelected?: boolean;
  onSelect?: () => void;
}): JSX.Element {
  const { moon, isSelected = false, onSelect } = props;
  const clamped = Math.max(0, Math.min(100, moon.illuminationPct));
  const strokeDashoffset = MOON_RING_CIRCUMFERENCE * (1 - clamped / 100);

  return (
    <div
      data-testid="live-sky-moon-card"
      onClick={onSelect}
      className={`rounded-2xl border p-5 transition-colors ${
        onSelect ? "cursor-pointer" : ""
      } ${
        isSelected
          ? "border-primary/60 bg-primary/10"
          : "border-border/70 bg-surface/75 hover:border-border"
      }`}
    >
      <div className="flex items-center gap-4">
        <div
          aria-hidden="true"
          className="relative flex h-[52px] w-[52px] shrink-0 items-center justify-center"
        >
          <svg
            width={MOON_RING_SIZE}
            height={MOON_RING_SIZE}
            viewBox={`0 0 ${MOON_RING_SIZE} ${MOON_RING_SIZE}`}
            className="-rotate-90"
          >
            <circle
              cx={MOON_RING_SIZE / 2}
              cy={MOON_RING_SIZE / 2}
              r={MOON_RING_RADIUS}
              fill="none"
              stroke="var(--border)"
              strokeWidth="4"
            />
            <circle
              cx={MOON_RING_SIZE / 2}
              cy={MOON_RING_SIZE / 2}
              r={MOON_RING_RADIUS}
              fill="none"
              stroke="var(--accent)"
              strokeWidth="4"
              strokeLinecap="round"
              strokeDasharray={MOON_RING_CIRCUMFERENCE}
              strokeDashoffset={strokeDashoffset}
            />
          </svg>
          <span className="absolute text-base text-accent" aria-hidden="true">
            ☽
          </span>
        </div>

        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
            Moon Right Now
          </p>
          <p className="mt-0.5 text-base font-semibold text-foreground">
            {moon.phaseName}{" "}
            <span className="font-normal text-foreground/65">
              · {moon.illuminationPct}% lit
            </span>
          </p>
          <p className="mt-0.5 text-xs text-foreground/65">
            {moon.paksha} Paksha · {moon.tithiName}
          </p>
        </div>
      </div>

      <dl className="mt-4 grid grid-cols-1 gap-3 border-t border-border/60 pt-3.5 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-[11px] font-semibold uppercase tracking-wider text-foreground/55">
            Sign (Rashi)
          </dt>
          <dd className="mt-0.5 font-semibold text-foreground">{moon.signName}</dd>
        </div>
        <div>
          <dt className="text-[11px] font-semibold uppercase tracking-wider text-foreground/55">
            Star (Nakshatra)
          </dt>
          <dd className="mt-0.5 font-medium text-foreground/90">
            {moon.nakshatraName} · Pada {moon.pada}
          </dd>
        </div>
        <div>
          <dt className="text-[11px] font-semibold uppercase tracking-wider text-foreground/55">
            Next Sign Shift
          </dt>
          <dd className="mt-0.5 font-medium text-foreground/90">
            {moon.nextSignName} on {formatSkyDate(moon.nextSignAt)},{" "}
            {formatSkyTime(moon.nextSignAt)}
          </dd>
        </div>
      </dl>
    </div>
  );
}
