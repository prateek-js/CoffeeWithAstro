"use client";

import { useId } from "react";

export interface MoonGraphicProps {
  size?: "sm" | "md" | "lg";
  illuminationPercent: number;
  waxing: boolean;
  className?: string;
}

const CRATERS: Array<{ cx: number; cy: number; r: number; opacity: number }> = [
  { cx: 40, cy: 36, r: 4.5, opacity: 0.3 },
  { cx: 58, cy: 44, r: 6, opacity: 0.22 },
  { cx: 46, cy: 58, r: 3, opacity: 0.28 },
  { cx: 62, cy: 62, r: 3.5, opacity: 0.2 },
  { cx: 36, cy: 50, r: 2.2, opacity: 0.25 },
];

/**
 * Two-circle terminator technique: a lit disc is overlaid by a same-radius
 * dark disc offset horizontally by 2R * illuminationFraction. At 0%
 * illumination the dark disc is concentric (fully covers the lit disc); at
 * 100% it is fully separated (no coverage). The offset direction determines
 * which side stays lit (waxing = right, waning = left).
 */
export function MoonGraphic({ size = "md", illuminationPercent, waxing, className = "" }: MoonGraphicProps) {
  const uid = useId();
  const dimensionClass = {
    sm: "w-10 h-10",
    md: "w-20 h-20",
    lg: "w-36 h-36 sm:w-40 sm:h-40",
  }[size];

  const R = 38;
  const fraction = Math.min(1, Math.max(0, illuminationPercent / 100));
  const offset = 2 * R * fraction;
  const dx = waxing ? -offset : offset;

  const clipId = `moon-disc-clip-${uid}`;
  const litGradId = `moon-lit-grad-${uid}`;

  return (
    <div className={`relative flex items-center justify-center select-none ${dimensionClass} ${className}`}>
      <svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" className="relative h-full w-full">
        <defs>
          <clipPath id={clipId}>
            <circle cx="50" cy="50" r={R} />
          </clipPath>
          <radialGradient id={litGradId} cx="50%" cy="50%" r="55%">
            <stop offset="0%" stopColor="var(--accent)" />
            <stop offset="100%" stopColor="var(--primary)" />
          </radialGradient>
        </defs>

        <g clipPath={`url(#${clipId})`}>
          <circle cx="50" cy="50" r={R} fill={`url(#${litGradId})`} />
          {CRATERS.map((crater, i) => (
            <circle
              key={i}
              cx={crater.cx}
              cy={crater.cy}
              r={crater.r}
              fill="var(--border)"
              opacity={crater.opacity}
            />
          ))}
          <circle cx={50 + dx} cy="50" r={R} fill="var(--surface-muted)" />
        </g>

        <circle cx="50" cy="50" r={R} fill="none" stroke="var(--border)" strokeWidth="1.5" />
      </svg>
    </div>
  );
}
