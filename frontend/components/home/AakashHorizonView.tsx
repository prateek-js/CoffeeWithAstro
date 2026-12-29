"use client";

import { useMemo, type JSX } from "react";

import type { AakashGraha, AakashSkySnapshot } from "@/lib/aakash-sky";

export interface AakashHorizonViewProps {
  sky: AakashSkySnapshot;
  selectedPlanet: string;
  onSelectPlanet: (name: string) => void;
}

const WIDTH = 960;
const HEIGHT = 430;
const HORIZON_Y = 286;
const TOP_PAD = 34;
const BOTTOM_PAD = 24;
const LEFT_PAD = 64;
const RIGHT_PAD = 64;
const INNER_WIDTH = WIDTH - LEFT_PAD - RIGHT_PAD;

// Deterministic faint background stars for the observatory sky dome
const BACKDROP_STARS: ReadonlyArray<{ x: number; y: number; r: number; o: number }> = [
  { x: 95, y: 74, r: 1.0, o: 0.45 },
  { x: 148, y: 122, r: 0.8, o: 0.3 },
  { x: 205, y: 58, r: 1.2, o: 0.5 },
  { x: 266, y: 108, r: 0.9, o: 0.35 },
  { x: 318, y: 46, r: 1.1, o: 0.45 },
  { x: 382, y: 86, r: 0.8, o: 0.28 },
  { x: 438, y: 42, r: 1.3, o: 0.55 },
  { x: 512, y: 66, r: 0.9, o: 0.38 },
  { x: 576, y: 48, r: 1.1, o: 0.46 },
  { x: 638, y: 92, r: 0.8, o: 0.32 },
  { x: 704, y: 56, r: 1.2, o: 0.5 },
  { x: 762, y: 112, r: 0.9, o: 0.35 },
  { x: 828, y: 68, r: 1.1, o: 0.45 },
  { x: 874, y: 136, r: 0.8, o: 0.3 },
  { x: 172, y: 194, r: 0.9, o: 0.28 },
  { x: 344, y: 162, r: 1.0, o: 0.32 },
  { x: 546, y: 148, r: 0.9, o: 0.3 },
  { x: 734, y: 184, r: 1.0, o: 0.34 },
  { x: 842, y: 206, r: 0.8, o: 0.25 },
  { x: 118, y: 228, r: 0.8, o: 0.25 },
];

/** Projects orthographic East (-1) .. West (+1) to SVG X. */
function projectX(domeX: number): number {
  return LEFT_PAD + ((domeX + 1) / 2) * INNER_WIDTH;
}

/**
 * Projects altitude (-90° .. +90°) to SVG Y.
 * Above horizon (+90°..0°) occupies TOP_PAD..HORIZON_Y for generous sky room.
 * Below horizon (0°..-90°) compresses cleanly into HORIZON_Y..(HEIGHT - BOTTOM_PAD).
 */
function projectY(altitudeDeg: number): number {
  if (altitudeDeg >= 0) {
    return HORIZON_Y - (altitudeDeg / 90) * (HORIZON_Y - TOP_PAD);
  }
  const belowHeight = HEIGHT - BOTTOM_PAD - HORIZON_Y;
  return HORIZON_Y + (Math.abs(altitudeDeg) / 90) * belowHeight;
}

interface PositionedGraha {
  body: AakashGraha;
  x: number;
  y: number;
  labelX: number;
  labelY: number;
  radius: number;
}

/**
 * Light collision solver for planet labels so closely clustered planets
 * (e.g., Sun + Mercury) remain readable without moving their true sky dots.
 */
function layoutGrahas(bodies: AakashGraha[]): PositionedGraha[] {
  const placed: PositionedGraha[] = bodies.map((body) => {
    const x = projectX(body.domeX);
    const y = projectY(body.altitudeDeg);
    const radius = body.name === "Sun" ? 13 : body.name === "Moon" ? 11.5 : body.isNode ? 8.5 : 9.5;
    return {
      body,
      x,
      y,
      labelX: x,
      labelY: y - radius - 8,
      radius,
    };
  });

  // Sort left-to-right to nudge overlapping labels cleanly upward/downward
  const sorted = [...placed].sort((a, b) => a.x - b.x);
  for (let i = 0; i < sorted.length; i += 1) {
    for (let j = 0; j < i; j += 1) {
      const curr = sorted[i];
      const prev = sorted[j];
      const dx = Math.abs(curr.labelX - prev.labelX);
      const dy = Math.abs(curr.labelY - prev.labelY);
      if (dx < 46 && dy < 18) {
        // Put the second label below its dot if space allows, otherwise nudge upward
        const belowY = curr.y + curr.radius + 15;
        if (Math.abs(belowY - prev.labelY) > 16 && belowY < HEIGHT - 10) {
          curr.labelY = belowY;
        } else {
          curr.labelY = Math.max(18, prev.labelY - 19);
        }
      }
    }
  }

  return placed;
}

function buildPolylines(
  points: ReadonlyArray<{ x: number; y: number; aboveHorizon: boolean }>,
): { abovePaths: string[]; belowPaths: string[] } {
  const abovePaths: string[] = [];
  const belowPaths: string[] = [];
  const total = points.length;
  if (total < 2) return { abovePaths, belowPaths };

  let currentAbove: string[] = [];
  let currentBelow: string[] = [];

  const flushAbove = () => {
    if (currentAbove.length >= 2) abovePaths.push(`M ${currentAbove.join(" L ")}`);
    currentAbove = [];
  };
  const flushBelow = () => {
    if (currentBelow.length >= 2) belowPaths.push(`M ${currentBelow.join(" L ")}`);
    currentBelow = [];
  };

  for (let i = 0; i <= total; i += 1) {
    const pt = points[i % total];
    const prev = i > 0 ? points[(i - 1) % total] : null;

    // Break segment if wrapping wildly across the SVG
    const jump = prev ? Math.hypot(pt.x - prev.x, pt.y - prev.y) > 220 : false;
    if (jump) {
      flushAbove();
      flushBelow();
    }

    const coord = `${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
    if (pt.aboveHorizon) {
      if (currentBelow.length > 0) flushBelow();
      currentAbove.push(coord);
    } else {
      if (currentAbove.length > 0) flushAbove();
      currentBelow.push(coord);
    }
  }

  flushAbove();
  flushBelow();
  return { abovePaths, belowPaths };
}

export function AakashHorizonView({
  sky,
  selectedPlanet,
  onSelectPlanet,
}: AakashHorizonViewProps): JSX.Element {
  const { abovePaths, belowPaths } = useMemo(() => {
    const pts = sky.eclipticArc.map((p) => ({
      x: projectX(p.domeX),
      y: projectY(p.altitudeDeg),
      aboveHorizon: p.aboveHorizon,
    }));
    return buildPolylines(pts);
  }, [sky.eclipticArc]);

  const grahas = useMemo(() => layoutGrahas(sky.bodies), [sky.bodies]);
  const moonNak = useMemo(
    () => sky.nakshatras.find((n) => n.isMoonNakshatra) ?? null,
    [sky.nakshatras],
  );

  // Subtle sky dome atmospheric palette responding to whether the Sun is up at this city
  const skyTopColor =
    sky.skyPhase === "day"
      ? "#152544"
      : sky.skyPhase === "twilight"
        ? "#161B33"
        : "#0B0E1A";
  const skyHorizonColor =
    sky.skyPhase === "day"
      ? "#263B5E"
      : sky.skyPhase === "twilight"
        ? "#3B2829"
        : "#151A2E";

  const alt30Y = projectY(30);
  const alt60Y = projectY(60);

  return (
    <div
      data-testid="aakash-horizon-view"
      className="relative overflow-hidden rounded-2xl border border-border/80 bg-[#0B0E1A]"
    >
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={`Live horizon sky over ${sky.city.name} showing the golden ecliptic arch, 27 nakshatras, and all 9 Vedic grahas`}
        className="block h-auto w-full select-none"
      >
        <defs>
          <linearGradient id="aakash-sky-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={skyTopColor} />
            <stop offset="72%" stopColor={skyHorizonColor} />
            <stop offset="100%" stopColor="#1B1926" />
          </linearGradient>
          <linearGradient id="aakash-earth-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#14131D" />
            <stop offset="100%" stopColor="#090A10" />
          </linearGradient>
          <radialGradient id="aakash-sun-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FBBF24" stopOpacity="0.65" />
            <stop offset="60%" stopColor="#F59E0B" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="aakash-moon-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#F8FAFC" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#E2E8F0" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Above-horizon sky backdrop */}
        <rect x="0" y="0" width={WIDTH} height={HORIZON_Y} fill="url(#aakash-sky-grad)" />

        {/* Below-horizon earth backdrop */}
        <rect
          x="0"
          y={HORIZON_Y}
          width={WIDTH}
          height={HEIGHT - HORIZON_Y}
          fill="url(#aakash-earth-grad)"
        />

        {/* Subtle starfield above horizon (brighter at night/twilight) */}
        <g opacity={sky.skyPhase === "day" ? 0.25 : 0.85}>
          {BACKDROP_STARS.map((star, idx) => (
            <circle
              key={idx}
              cx={star.x}
              cy={star.y}
              r={star.r}
              fill="#F8E7C8"
              opacity={star.o}
            />
          ))}
        </g>

        {/* Subtle altitude guide lines (+30° and +60°) */}
        <g stroke="#F5D79E" strokeOpacity="0.12" strokeDasharray="3 6">
          <line x1={LEFT_PAD} y1={alt30Y} x2={WIDTH - RIGHT_PAD} y2={alt30Y} />
          <line x1={LEFT_PAD} y1={alt60Y} x2={WIDTH - RIGHT_PAD} y2={alt60Y} />
        </g>
        <text
          x={LEFT_PAD - 8}
          y={alt30Y + 3}
          textAnchor="end"
          fill="#E5D5B8"
          fillOpacity="0.4"
          fontSize="10"
          fontFamily="monospace"
        >
          30°
        </text>
        <text
          x={LEFT_PAD - 8}
          y={alt60Y + 3}
          textAnchor="end"
          fill="#E5D5B8"
          fillOpacity="0.4"
          fontSize="10"
          fontFamily="monospace"
        >
          60°
        </text>

        {/* Subtle central meridian hairline */}
        <line
          x1={WIDTH / 2}
          y1={TOP_PAD - 8}
          x2={WIDTH / 2}
          y2={HORIZON_Y}
          stroke="#F5D79E"
          strokeOpacity="0.12"
          strokeDasharray="2 5"
        />
        <text
          x={WIDTH / 2}
          y={TOP_PAD - 14}
          textAnchor="middle"
          fill="#E5D5B8"
          fillOpacity="0.55"
          fontSize="10.5"
          letterSpacing="0.12em"
        >
          OVERHEAD · ZENITH
        </text>

        {/* Below-horizon golden ecliptic path (soft dashed curve) */}
        <g fill="none" stroke="#E5B15A" strokeOpacity="0.28" strokeWidth="1.6" strokeDasharray="4 5">
          {belowPaths.map((d, i) => (
            <path key={`below-${i}`} d={d} />
          ))}
        </g>

        {/* Above-horizon golden ecliptic path (luminous solid arch) */}
        <g fill="none">
          {abovePaths.map((d, i) => (
            <g key={`above-${i}`}>
              <path d={d} stroke="#F59E0B" strokeOpacity="0.2" strokeWidth="6" strokeLinecap="round" />
              <path d={d} stroke="#F3C677" strokeOpacity="0.88" strokeWidth="2.1" strokeLinecap="round" />
            </g>
          ))}
        </g>

        {/* 27 Nakshatra stars dotted along the golden ecliptic path */}
        <g>
          {sky.nakshatras.map((nak) => {
            const x = projectX(nak.domeX);
            const y = projectY(nak.altitudeDeg);
            return (
              <g key={nak.index}>
                {nak.isMoonNakshatra && (
                  <circle
                    cx={x}
                    cy={y}
                    r="11"
                    fill="#F59E0B"
                    fillOpacity="0.18"
                    stroke="#FCD34D"
                    strokeOpacity="0.7"
                    strokeWidth="1"
                  />
                )}
                <circle
                  cx={x}
                  cy={y}
                  r={nak.isMoonNakshatra ? 3.2 : nak.aboveHorizon ? 2 : 1.3}
                  fill={nak.isMoonNakshatra ? "#FDE68A" : "#F5D79E"}
                  opacity={nak.isMoonNakshatra ? 1 : nak.aboveHorizon ? 0.78 : 0.3}
                >
                  <title>{`${nak.name} Nakshatra (lord: ${nak.lord})`}</title>
                </circle>
              </g>
            );
          })}
        </g>

        {/* Subtle label for Moon's current Nakshatra if clearly visible */}
        {moonNak && (
          <text
            x={projectX(moonNak.domeX)}
            y={projectY(moonNak.altitudeDeg) + (moonNak.aboveHorizon ? 22 : 19)}
            textAnchor="middle"
            fill="#FDE68A"
            fillOpacity="0.75"
            fontSize="9.5"
            letterSpacing="0.06em"
          >
            ★ {moonNak.name}
          </text>
        )}

        {/* Crisp Horizon Line */}
        <line
          x1="28"
          y1={HORIZON_Y}
          x2={WIDTH - 28}
          y2={HORIZON_Y}
          stroke="#F3C677"
          strokeOpacity="0.6"
          strokeWidth="1.4"
        />

        {/* Cardinal & Horizon Orientation Labels */}
        <g fontSize="11" fontWeight="600" letterSpacing="0.08em">
          <text x={LEFT_PAD} y={HORIZON_Y + 18} textAnchor="start" fill="#F3C677">
            E · SUNRISE
          </text>
          <text x={LEFT_PAD} y={HORIZON_Y + 32} textAnchor="start" fill="#D4C7B2" fillOpacity="0.68" fontSize="10" fontWeight="400">
            {sky.lagna.signName} rising
          </text>

          <text x={WIDTH / 2} y={HORIZON_Y + 18} textAnchor="middle" fill="#D4C7B2" fillOpacity="0.72">
            HORIZON LINE
          </text>

          <text x={WIDTH - RIGHT_PAD} y={HORIZON_Y + 18} textAnchor="end" fill="#F3C677">
            W · SUNSET
          </text>
        </g>

        {/* Above vs Below Horizon quiet edge guidance */}
        <text
          x={WIDTH - 28}
          y={HORIZON_Y - 10}
          textAnchor="end"
          fill="#E5D5B8"
          fillOpacity="0.58"
          fontSize="10"
        >
          ▲ Above line · Up in your sky
        </text>
        <text
          x={WIDTH - 28}
          y={HEIGHT - 10}
          textAnchor="end"
          fill="#C5B9A6"
          fillOpacity="0.45"
          fontSize="10"
        >
          ▼ Below line · Set for now
        </text>

        {/* All 9 Vedic Grahas plotted on the sky dome */}
        <g>
          {grahas.map(({ body, x, y, labelX, labelY, radius }) => {
            const isSelected = body.name === selectedPlanet;
            const opacity = body.aboveHorizon ? 1 : 0.62;

            return (
              <g
                key={body.name}
                role="button"
                tabIndex={0}
                aria-label={`${body.name} in ${body.signName}, ${body.aboveHorizon ? "above horizon" : "below horizon"} at ${Math.round(body.altitudeDeg)} degrees`}
                data-testid={`horizon-body-${body.name.toLowerCase()}`}
                data-above-horizon={body.aboveHorizon ? "true" : "false"}
                onClick={() => onSelectPlanet(body.name)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectPlanet(body.name);
                  }
                }}
                className="cursor-pointer focus:outline-none"
                style={{ opacity }}
              >
                {/* Glow halo for Sun, Moon, or selected body */}
                {body.name === "Sun" && (
                  <circle cx={x} cy={y} r="28" fill="url(#aakash-sun-glow)" />
                )}
                {body.name === "Moon" && (
                  <circle cx={x} cy={y} r="22" fill="url(#aakash-moon-glow)" />
                )}

                {/* Selection ring */}
                {isSelected && (
                  <circle
                    cx={x}
                    cy={y}
                    r={radius + 6}
                    fill="none"
                    stroke="#FDE68A"
                    strokeWidth="1.8"
                  />
                )}

                {/* Subtle outer ring for below-horizon or lunar nodes */}
                {(!body.aboveHorizon || body.isNode) && (
                  <circle
                    cx={x}
                    cy={y}
                    r={radius + 2.5}
                    fill="none"
                    stroke={body.color}
                    strokeOpacity="0.65"
                    strokeWidth="1.1"
                    strokeDasharray={body.isNode ? "2 2" : "3 2"}
                  />
                )}

                {/* Planet circle */}
                <circle
                  cx={x}
                  cy={y}
                  r={radius}
                  fill={body.isNode ? "#181426" : body.color}
                  stroke={isSelected ? "#FFFFFF" : "#0B0E1A"}
                  strokeWidth={isSelected ? 2 : 1.8}
                />

                {/* Glyph inside planet circle */}
                <text
                  x={x}
                  y={y + 3.5}
                  textAnchor="middle"
                  fill={body.isNode ? body.color : "#0B0E1A"}
                  fontSize={body.name === "Sun" ? "11" : "10"}
                  fontWeight="700"
                >
                  {body.glyph}
                </text>

                {/* Clear planet name label */}
                <text
                  x={labelX}
                  y={labelY}
                  textAnchor="middle"
                  fill={isSelected ? "#FDE68A" : body.aboveHorizon ? "#FAF6EE" : "#C5B9A6"}
                  fontSize={isSelected ? "11.5" : "10.5"}
                  fontWeight={isSelected ? "700" : "600"}
                >
                  {body.shortLabel}
                  {body.retrograde && !body.isNode ? " ℞" : ""}
                </text>

                <title>
                  {`${body.name} · ${body.signName} (${body.nakshatraName} Pada ${body.pada}) · ${
                    body.aboveHorizon ? "Above horizon" : "Below horizon"
                  } (${Math.round(body.altitudeDeg)}° ${body.compass})`}
                </title>
              </g>
            );
          })}
        </g>
      </svg>
    </div>
  );
}
