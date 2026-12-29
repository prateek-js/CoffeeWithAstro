"use client";

import type { JSX } from "react";

import { orbPosition, type OrreryOrb } from "@/lib/live-sky";
import { ZODIAC_SIGNS, ZODIAC_SYMBOLS } from "@/lib/moon-transit-engine";

const VIEWBOX_SIZE = 400;
export const WHEEL_CENTER = VIEWBOX_SIZE / 2;
export const RASHI_RING_RADIUS = 148;
export const RASHI_LABEL_RADIUS = 176;
const INNER_WEDGE_RADIUS = 24;
const NAKSHATRA_TICK_INNER = 138;
const ORBIT_RADII = [34, 48, 62, 76, 90, 104, 116, 126, 134] as const;

const ORB_SHORT_LABELS: Record<string, string> = {
  Sun: "Sun",
  Moon: "Moon",
  Mars: "Mar",
  Mercury: "Mer",
  Jupiter: "Jup",
  Venus: "Ven",
  Saturn: "Sat",
  Rahu: "Rah",
  Ketu: "Ket",
};

const ORB_COLORS: Record<string, string> = {
  Sun: "#f59e0b",
  Moon: "#e2e8f0",
  Mars: "#ea580c",
  Mercury: "#10b981",
  Jupiter: "#eab308",
  Venus: "#f472b6",
  Saturn: "#94a3b8",
  Rahu: "#a78bfa",
  Ketu: "#c084fc",
};

export function fallbackOrbitRadius(orbit: number): number {
  const index = Math.min(Math.max(orbit, 1), ORBIT_RADII.length) - 1;
  return ORBIT_RADII[index];
}

export function orbAriaLabel(orb: OrreryOrb): string {
  return `${orb.name}, ${orb.signName}, ${orb.nakshatraName} pada ${orb.pada}`;
}

function pointOnWheel(longitudeDeg: number, radius: number): { x: number; y: number } {
  const { x, z } = orbPosition(longitudeDeg, radius);
  return { x: WHEEL_CENTER + x, y: WHEEL_CENTER + z };
}

function signWedgePath(signIndex: number): string {
  const startDeg = signIndex * 30;
  const endDeg = startDeg + 30;
  const outerStart = pointOnWheel(startDeg, RASHI_RING_RADIUS);
  const outerEnd = pointOnWheel(endDeg, RASHI_RING_RADIUS);
  const innerEnd = pointOnWheel(endDeg, INNER_WEDGE_RADIUS);
  const innerStart = pointOnWheel(startDeg, INNER_WEDGE_RADIUS);

  return [
    `M ${outerStart.x} ${outerStart.y}`,
    `A ${RASHI_RING_RADIUS} ${RASHI_RING_RADIUS} 0 0 1 ${outerEnd.x} ${outerEnd.y}`,
    `L ${innerEnd.x} ${innerEnd.y}`,
    `A ${INNER_WEDGE_RADIUS} ${INNER_WEDGE_RADIUS} 0 0 0 ${innerStart.x} ${innerStart.y}`,
    "Z",
  ].join(" ");
}

interface SkyOrreryFallbackProps {
  orbs: OrreryOrb[];
  selectedOrbName?: string | null;
  onSelectOrb?: (name: string) => void;
}

export function SkyOrreryFallback({
  orbs,
  selectedOrbName = null,
  onSelectOrb,
}: SkyOrreryFallbackProps): JSX.Element {
  const uniqueOrbits = Array.from(new Set(orbs.map((o) => fallbackOrbitRadius(o.orbit))));
  const selectedOrb = selectedOrbName
    ? orbs.find((o) => o.name === selectedOrbName) ?? null
    : null;
  const selectedSignIndex = selectedOrb ? Math.floor((((selectedOrb.longitude % 360) + 360) % 360) / 30) : -1;

  return (
    <div
      data-testid="sky-orrery-fallback"
      className="flex h-full w-full items-center justify-center p-1 sm:p-2"
    >
      <svg
        viewBox={`0 0 ${VIEWBOX_SIZE} ${VIEWBOX_SIZE}`}
        className="h-full w-full max-w-[460px] select-none"
        role="group"
        aria-label="Current sidereal zodiac wheel with Earth at the centre and nine Vedic grahas across twelve signs"
      >
        <defs>
          <radialGradient id="wheel-core-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.12" />
            <stop offset="100%" stopColor="var(--primary)" stopOpacity="0" />
          </radialGradient>
        </defs>

        <circle cx={WHEEL_CENTER} cy={WHEEL_CENTER} r={RASHI_RING_RADIUS} fill="url(#wheel-core-glow)" />

        {selectedSignIndex >= 0 && (
          <path
            d={signWedgePath(selectedSignIndex)}
            fill="var(--primary)"
            fillOpacity="0.14"
            stroke="var(--primary)"
            strokeOpacity="0.35"
            strokeWidth="1"
          />
        )}

        {ZODIAC_SIGNS.map((sign, i) => {
          const inner = pointOnWheel(i * 30, INNER_WEDGE_RADIUS);
          const outer = pointOnWheel(i * 30, RASHI_RING_RADIUS);
          return (
            <line
              key={`spoke-${sign}`}
              x1={inner.x}
              y1={inner.y}
              x2={outer.x}
              y2={outer.y}
              stroke="var(--border)"
              strokeWidth="0.85"
              strokeOpacity="0.7"
            />
          );
        })}

        <circle
          cx={WHEEL_CENTER}
          cy={WHEEL_CENTER}
          r={RASHI_RING_RADIUS}
          fill="none"
          stroke="var(--accent)"
          strokeOpacity="0.55"
          strokeWidth="1.25"
        />

        {Array.from({ length: 27 }, (_, i) => {
          const deg = i * (360 / 27);
          const inner = pointOnWheel(deg, NAKSHATRA_TICK_INNER);
          const outer = pointOnWheel(deg, RASHI_RING_RADIUS);
          return (
            <line
              key={i}
              x1={inner.x}
              y1={inner.y}
              x2={outer.x}
              y2={outer.y}
              stroke="var(--accent)"
              strokeOpacity="0.32"
              strokeWidth="0.75"
            />
          );
        })}

        {uniqueOrbits.map((radius) => (
          <circle
            key={radius}
            cx={WHEEL_CENTER}
            cy={WHEEL_CENTER}
            r={radius}
            fill="none"
            stroke="var(--foreground)"
            strokeOpacity="0.1"
            strokeWidth="0.7"
            strokeDasharray="2 3"
          />
        ))}

        {selectedOrb && (() => {
          const rim = pointOnWheel(selectedOrb.longitude, RASHI_RING_RADIUS);
          return (
            <line
              x1={WHEEL_CENTER}
              y1={WHEEL_CENTER}
              x2={rim.x}
              y2={rim.y}
              stroke="var(--accent)"
              strokeWidth="1.2"
              strokeDasharray="3 3"
              strokeOpacity="0.8"
            />
          );
        })()}

        {ZODIAC_SIGNS.map((sign, i) => {
          const { x, y } = pointOnWheel(i * 30 + 15, RASHI_LABEL_RADIUS);
          const isSelectedSign = i === selectedSignIndex;
          return (
            <text
              key={sign}
              data-testid="sky-rashi-label"
              x={x}
              y={y}
              textAnchor="middle"
              dominantBaseline="central"
              fill={isSelectedSign ? "var(--accent)" : "var(--foreground)"}
              fillOpacity={isSelectedSign ? 1 : 0.78}
              fontSize={isSelectedSign ? "10" : "9"}
              fontWeight={isSelectedSign ? 700 : 500}
            >
              {ZODIAC_SYMBOLS[i]} {sign}
            </text>
          );
        })}

        <circle
          cx={WHEEL_CENTER}
          cy={WHEEL_CENTER}
          r={18}
          fill="var(--surface)"
          stroke="var(--accent)"
          strokeOpacity="0.65"
          strokeWidth="1.2"
        />
        <circle cx={WHEEL_CENTER} cy={WHEEL_CENTER} r={4.5} fill="var(--accent)" />
        <text
          x={WHEEL_CENTER}
          y={WHEEL_CENTER + 12.5}
          textAnchor="middle"
          fill="var(--foreground)"
          fillOpacity="0.72"
          fontSize="7.5"
          fontWeight={600}
        >
          Earth
        </text>

        {orbs.map((orb) => {
          const radius = fallbackOrbitRadius(orb.orbit);
          const { x, y } = pointOnWheel(orb.longitude, radius);
          const isSelected = selectedOrbName === orb.name;
          const orbColor = ORB_COLORS[orb.name] ?? "var(--accent)";
          const shortName = ORB_SHORT_LABELS[orb.name] ?? orb.name.slice(0, 3);
          const labelOffsetY = y < WHEEL_CENTER ? -11 : 14;

          return (
            <g
              key={orb.name}
              data-testid="sky-orb"
              data-orb={orb.name}
              role="img"
              aria-label={orbAriaLabel(orb)}
              tabIndex={onSelectOrb ? 0 : undefined}
              onClick={onSelectOrb ? () => onSelectOrb(orb.name) : undefined}
              onKeyDown={
                onSelectOrb
                  ? (e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onSelectOrb(orb.name);
                      }
                    }
                  : undefined
              }
              className={onSelectOrb ? "cursor-pointer focus:outline-none" : undefined}
            >
              <title>{orbAriaLabel(orb)}</title>
              <circle
                cx={x}
                cy={y}
                r={isSelected ? 7.2 : 5.4}
                fill={orbColor}
                stroke={isSelected ? "var(--foreground)" : "var(--background)"}
                strokeWidth={isSelected ? 2 : 1.4}
              />
              {isSelected && (
                <circle
                  cx={x}
                  cy={y}
                  r={11.5}
                  fill="none"
                  stroke="var(--accent)"
                  strokeWidth="1.2"
                  strokeOpacity="0.85"
                />
              )}
              <text
                x={x}
                y={y + labelOffsetY}
                textAnchor="middle"
                fill={isSelected ? "var(--accent)" : "var(--foreground)"}
                fontSize={isSelected ? "10" : "8.8"}
                fontWeight={isSelected ? 700 : 600}
                paintOrder="stroke"
                stroke="var(--background)"
                strokeWidth="2.8"
                strokeLinejoin="round"
              >
                {orb.glyph} {shortName}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
