"use client";

import type { JSX } from "react";

import { orbPosition, type OrreryOrb } from "@/lib/live-sky";
import { ZODIAC_SIGNS, ZODIAC_SYMBOLS } from "@/lib/moon-transit-engine";

/**
 * Shared geometry for the geocentric wheel, exported so tests (and the 3D
 * scene) can place markers from the same numbers the fallback draws.
 * `WHEEL_CENTER` is the SVG viewBox centre in px; the zodiac convention is
 * `orbPosition`'s: 0 deg Aries at the top (-z / -y), longitude increasing
 * clockwise from above.
 */
export const WHEEL_CENTER = 150;
export const RASHI_RING_RADIUS = 138;
/** Label ring sits just inside the zodiac ring so the text never clips. */
export const RASHI_LABEL_RADIUS = RASHI_RING_RADIUS - 20;
/** Orbit 1..9 fan out between these radii (Moon innermost, nodes outermost). */
const ORBIT_RADII = [30, 44, 58, 72, 86, 100, 112, 124, 130] as const;

/** Radius in scene units for a Chaldean orbit index (1 = Moon innermost). */
export function fallbackOrbitRadius(orbit: number): number {
  return ORBIT_RADII[Math.min(Math.max(orbit, 1), ORBIT_RADII.length) - 1];
}

/**
 * Accessible label for one orb, worded so it reads the same as the graha
 * list row: "Saturn, Pisces, Uttara Bhadrapada pada 3".
 */
export function orbAriaLabel(orb: OrreryOrb): string {
  return `${orb.name}, ${orb.signName}, ${orb.nakshatraName} pada ${orb.pada}`;
}

/**
 * SVG fallback for the orrery: a static geocentric zodiac wheel with the
 * same orb placements as the 3D scene. No transitions — when WebGL is
 * unavailable or the visitor prefers reduced motion, the wheel still shows
 * the real sidereal longitudes at every data change, just without motion.
 */
export function SkyOrreryFallback(props: { orbs: OrreryOrb[] }): JSX.Element {
  const { orbs } = props;

  return (
    <div data-testid="sky-orrery-fallback" className="relative w-full">
      {/* role="group", not "img": ARIA 1.2 makes img children-presentational
          and Chromium/Firefox do not rescue nested roles, so an img root
          would suppress the per-orb role="img" labels below. A labelled
          group keeps the wheel summary AND the per-orb labels reachable. */}
      <svg
        viewBox={`0 0 ${WHEEL_CENTER * 2} ${WHEEL_CENTER * 2}`}
        className="mx-auto h-auto w-full max-w-md sm:max-w-lg"
        role="group"
        aria-label="Geocentric zodiac wheel with the nine grahas at their current sidereal longitudes"
      >
        {/* Orbit rings, faint, under everything. Small phones see the same
            two-band reduction as the 3D scene (hidden below sm) so the
            wheel stays legible at 390 px. */}
        {ORBIT_RADII.map((radius, i) => (
          <circle
            key={radius}
            data-testid="sky-orbit-ring"
            cx={WHEEL_CENTER}
            cy={WHEEL_CENTER}
            r={radius}
            className={`fill-none stroke-border/50 ${i % 2 === 1 ? "hidden sm:block" : ""}`}
            strokeWidth={1}
          />
        ))}

        {/* Outer zodiac ring */}
        <circle
          cx={WHEEL_CENTER}
          cy={WHEEL_CENTER}
          r={RASHI_RING_RADIUS}
          className="fill-none stroke-border"
          strokeWidth={1.5}
        />

        {/* Rashi boundary ticks: 12 spokes at 0/30/.../330 deg */}
        {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => {
          const inner = svgPoint(WHEEL_CENTER, RASHI_RING_RADIUS - 12, deg);
          const outer = svgPoint(WHEEL_CENTER, RASHI_RING_RADIUS, deg);
          return (
            <line
              key={deg}
              x1={inner.x}
              y1={inner.y}
              x2={outer.x}
              y2={outer.y}
              className="stroke-border/70"
              strokeWidth={1}
            />
          );
        })}

        {/* Earth at the centre of the geocentric wheel */}
        <circle
          cx={WHEEL_CENTER}
          cy={WHEEL_CENTER}
          r={6}
          className="fill-primary/30 stroke-primary"
          strokeWidth={1.5}
        />
        <text
          x={WHEEL_CENTER}
          y={WHEEL_CENTER + 4}
          textAnchor="middle"
          className="fill-foreground text-[9px]"
          aria-hidden="true"
        >
          ⊕
        </text>

        {/* 12 rashi labels on the outer ring, each at its sign midpoint */}
        {ZODIAC_SIGNS.map((sign, i) => {
          const point = svgPoint(WHEEL_CENTER, RASHI_LABEL_RADIUS, i * 30 + 15);
          return (
            <text
              key={sign}
              data-testid="sky-rashi-label"
              data-sign={sign}
              x={point.x}
              y={point.y}
              textAnchor="middle"
              className="fill-foreground/80 text-[11px] font-medium"
            >
              {ZODIAC_SYMBOLS[i]} {sign}
            </text>
          );
        })}

        {/* One marker per graha at its real sidereal longitude */}
        {orbs.map((orb) => {
          const point = svgPoint(
            WHEEL_CENTER,
            fallbackOrbitRadius(orb.orbit),
            orb.longitude,
          );
          return (
            <g
              key={orb.name}
              data-testid="sky-orb"
              data-orb={orb.name}
              role="img"
              aria-label={orbAriaLabel(orb)}
            >
              <circle
                cx={point.x}
                cy={point.y}
                r={9}
                className="fill-surface stroke-primary"
                strokeWidth={1.5}
              />
              <text
                x={point.x}
                y={point.y + 4.5}
                textAnchor="middle"
                className="fill-foreground text-[11px] font-semibold"
              >
                {orb.glyph}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/** Polar helper shared by the wheel's static decorations (ticks). */
function svgPoint(
  center: number,
  radius: number,
  longitudeDeg: number,
): { x: number; y: number } {
  const { x, z } = orbPosition(longitudeDeg, radius);
  return { x: center + x, y: center + z };
}
