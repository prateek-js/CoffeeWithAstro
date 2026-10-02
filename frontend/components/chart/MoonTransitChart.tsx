"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import {
  calculateMoonIngressSchedule,
  calculateTransitingPlanets,
  HouseIngressEvent,
  MoonTransitDetails,
  MOON_GOCHAR_RULES,
  NAKSHATRAS,
  PlanetaryPosition,
  ZODIAC_SIGNS,
  ZODIAC_SYMBOLS,
} from "@/lib/moon-transit-engine";
import type { ChartData } from "@/types/chart";
import { ChartExpandModal } from "@/components/chart/ChartExpandModal";

export interface MoonTransitChartProps {
  natalChart?: ChartData | null;
  kundliId?: string;
}

type MotionMode = "continuous" | "houseJump";
type ChartViewType = "allThree" | "circular" | "north" | "south";
type ReferenceFrame = "moon" | "lagna" | "natural";

const PRESET_RANGES = [
  { label: "7 Days", days: 7 },
  { label: "14 Days", days: 14 },
  { label: "28 Days (Full Cycle)", days: 28 },
  { label: "60 Days", days: 60 },
  { label: "90 Days", days: 90 },
];

const SPEED_OPTIONS = [
  { label: "0.5x", value: 0.5 },
  { label: "1x", value: 1 },
  { label: "2x", value: 2 },
  { label: "5x", value: 5 },
  { label: "10x", value: 10 },
  { label: "25x", value: 25 },
];

// North Indian diamond geometry (300 x 300 SVG)
const NORTH_HOUSE_COORDS: Record<
  number,
  { labelX: number; labelY: number; points: string }
> = {
  1: { labelX: 150, labelY: 75, points: "150,0 225,75 150,150 75,75" },
  2: { labelX: 75, labelY: 38, points: "0,0 150,0 75,75" },
  3: { labelX: 38, labelY: 75, points: "0,150 0,0 75,75" },
  4: { labelX: 75, labelY: 150, points: "0,150 75,75 150,150 75,225" },
  5: { labelX: 38, labelY: 225, points: "0,300 0,150 75,225" },
  6: { labelX: 75, labelY: 262, points: "150,300 0,300 75,225" },
  7: { labelX: 150, labelY: 225, points: "150,300 225,225 150,150 75,225" },
  8: { labelX: 225, labelY: 262, points: "300,300 150,300 225,225" },
  9: { labelX: 262, labelY: 225, points: "300,150 300,300 225,225" },
  10: { labelX: 225, labelY: 150, points: "300,150 225,225 150,150 225,75" },
  11: { labelX: 262, labelY: 75, points: "300,0 300,150 225,75" },
  12: { labelX: 225, labelY: 38, points: "150,0 300,0 225,75" },
};

// South Indian fixed sign grid (400 x 400 SVG)
const SOUTH_SIGN_GRID = [
  { signIndex: 11, col: 0, row: 0 }, // Pisces
  { signIndex: 0, col: 1, row: 0 },  // Aries
  { signIndex: 1, col: 2, row: 0 },  // Taurus
  { signIndex: 2, col: 3, row: 0 },  // Gemini
  { signIndex: 3, col: 3, row: 1 },  // Cancer
  { signIndex: 4, col: 3, row: 2 },  // Leo
  { signIndex: 5, col: 3, row: 3 },  // Virgo
  { signIndex: 6, col: 2, row: 3 },  // Libra
  { signIndex: 7, col: 1, row: 3 },  // Scorpio
  { signIndex: 8, col: 0, row: 3 },  // Sagittarius
  { signIndex: 9, col: 0, row: 2 },  // Capricorn
  { signIndex: 10, col: 0, row: 1 }, // Aquarius
];

/** Polar coordinate helper for circular wheel */
function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180.0;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

/** SVG Arc path generator for annular sectors */
function describeArc(
  cx: number,
  cy: number,
  rInner: number,
  rOuter: number,
  startAngle: number,
  endAngle: number,
) {
  const p1 = polarToCartesian(cx, cy, rOuter, startAngle);
  const p2 = polarToCartesian(cx, cy, rOuter, endAngle);
  const p3 = polarToCartesian(cx, cy, rInner, endAngle);
  const p4 = polarToCartesian(cx, cy, rInner, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? "0" : "1";

  return [
    `M ${p1.x} ${p1.y}`,
    `A ${rOuter} ${rOuter} 0 ${largeArc} 1 ${p2.x} ${p2.y}`,
    `L ${p3.x} ${p3.y}`,
    `A ${rInner} ${rInner} 0 ${largeArc} 0 ${p4.x} ${p4.y}`,
    "Z",
  ].join(" ");
}

export function MoonTransitChart({ natalChart }: MoonTransitChartProps) {
  // Extract natal Moon and Ascendant from natal chart
  const natalMoonSignIndex = useMemo(() => {
    if (!natalChart) return 1; // Default Taurus
    const moon = natalChart.planets.find((p) => p.name === "Moon");
    return moon ? moon.sign_index : 1;
  }, [natalChart]);

  const natalAscendantSignIndex = useMemo(() => {
    if (!natalChart) return 0; // Default Aries
    const asc = natalChart.planets.find((p) => p.name === "Ascendant");
    if (asc) return asc.sign_index;
    return natalChart.house_cusps?.ascendant
      ? Math.floor(natalChart.house_cusps.ascendant / 30)
      : 0;
  }, [natalChart]);

  // View States
  const [chartView, setChartView] = useState<ChartViewType>("allThree");
  const [referenceFrame, setReferenceFrame] = useState<ReferenceFrame>("moon");
  const [motionMode, setMotionMode] = useState<MotionMode>("continuous");
  const [selectedHouse, setSelectedHouse] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<"jumpTable" | "ephemeris" | "rules">("jumpTable");
  const [isExpanded, setIsExpanded] = useState(false);

  // Date Range & Transport States
  const [startDate] = useState(() => new Date());
  const [rangeDays, setRangeDays] = useState(28);
  const [simulatedTime, setSimulatedTime] = useState(() => new Date());
  const [isPlaying, setIsPlaying] = useState(false);
  const [playSpeed, setPlaySpeed] = useState(1);

  const endDate = useMemo(() => {
    return new Date(startDate.getTime() + rangeDays * 24 * 3600 * 1000);
  }, [startDate, rangeDays]);

  // Reference sign index
  const activeReferenceSignIndex = useMemo(() => {
    if (referenceFrame === "moon") return natalMoonSignIndex;
    if (referenceFrame === "lagna") return natalAscendantSignIndex;
    return 0; // Natural sky (Aries = House 1)
  }, [referenceFrame, natalMoonSignIndex, natalAscendantSignIndex]);

  // Ingress schedule across date range
  const ingressSchedule = useMemo(() => {
    return calculateMoonIngressSchedule(startDate, endDate, activeReferenceSignIndex);
  }, [startDate, endDate, activeReferenceSignIndex]);

  // Real-time planetary positions for simulatedTime
  const { planets: currentPlanets, moon: currentMoon } = useMemo(() => {
    return calculateTransitingPlanets(simulatedTime, activeReferenceSignIndex);
  }, [simulatedTime, activeReferenceSignIndex]);

  // Group planets by house for charts
  const planetsByHouse = useMemo(() => {
    const map = new Map<number, PlanetaryPosition[]>();
    for (let h = 1; h <= 12; h++) map.set(h, []);
    for (const p of currentPlanets) {
      const list = map.get(p.houseNumber) ?? [];
      list.push(p);
      map.set(p.houseNumber, list);
    }
    return map;
  }, [currentPlanets]);

  // Animation frame loop
  const animRef = useRef<number | null>(null);
  const lastTickRef = useRef<number>(Date.now());

  useEffect(() => {
    if (!isPlaying) {
      if (animRef.current) cancelAnimationFrame(animRef.current);
      return;
    }

    const loop = () => {
      const nowTick = Date.now();
      const deltaMs = nowTick - lastTickRef.current;
      lastTickRef.current = nowTick;

      // 1 real second = 6 simulated hours * playSpeed
      const simulatedDeltaMs = deltaMs * 21600 * playSpeed;

      setSimulatedTime((prev) => {
        const nextTimeMs = prev.getTime() + simulatedDeltaMs;
        if (nextTimeMs >= endDate.getTime()) {
          return new Date(startDate.getTime()); // Loop
        }
        return new Date(nextTimeMs);
      });

      animRef.current = requestAnimationFrame(loop);
    };

    lastTickRef.current = Date.now();
    animRef.current = requestAnimationFrame(loop);

    return () => {
      if (animRef.current) cancelAnimationFrame(animRef.current);
    };
  }, [isPlaying, playSpeed, startDate, endDate]);

  // Progress percentage (0 - 100)
  const progressPct = useMemo(() => {
    const total = endDate.getTime() - startDate.getTime();
    if (total <= 0) return 0;
    const current = simulatedTime.getTime() - startDate.getTime();
    return Math.max(0, Math.min(100, (current / total) * 100));
  }, [simulatedTime, startDate, endDate]);

  const handleScrubberChange = (pct: number) => {
    const total = endDate.getTime() - startDate.getTime();
    const nextMs = startDate.getTime() + (pct / 100) * total;
    setSimulatedTime(new Date(nextMs));
  };

  const stepTime = (hours: number) => {
    setSimulatedTime((prev) => new Date(prev.getTime() + hours * 3600 * 1000));
  };

  const jumpToIngress = (event: HouseIngressEvent) => {
    setSimulatedTime(new Date(event.ingressTime.getTime() + 1000 * 60 * 5));
    setSelectedHouse(event.houseFromMoon);
  };

  const stepHouse = (direction: 1 | -1) => {
    const currentMs = simulatedTime.getTime();
    if (direction === 1) {
      const nextIngress = ingressSchedule.find((e) => e.ingressTime.getTime() > currentMs + 60000);
      if (nextIngress) {
        jumpToIngress(nextIngress);
      } else {
        stepTime(54);
      }
    } else {
      const pastIngresses = ingressSchedule.filter(
        (e) => e.ingressTime.getTime() < currentMs - 60000,
      );
      if (pastIngresses.length > 0) {
        jumpToIngress(pastIngresses[pastIngresses.length - 1]);
      } else {
        stepTime(-54);
      }
    }
  };

  const handleResetToNow = () => {
    setIsPlaying(false);
    setSimulatedTime(new Date());
  };

  const formatDateTime = (date: Date) => {
    return date.toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  };

  const inspectedHouseNumber = selectedHouse ?? currentMoon.houseNumber;
  const inspectedHouseRule = MOON_GOCHAR_RULES[inspectedHouseNumber] || {
    quality: "neutral" as const,
    title: `House ${inspectedHouseNumber}`,
    summary: "Balanced planetary transit.",
    coffeeRecommendation: "Signature House Blend.",
  };

  // --- RENDERERS FOR THE THREE CHARTS ---

  // 1. Circular Zodiac Wheel Chart (400x400)
  const renderCircularWheel = (isCompact = false) => {
    const cx = 200;
    const cy = 200;
    const rOuter = isCompact ? 180 : 190;
    const rSignsInner = isCompact ? 148 : 155;
    const rNakshatraInner = isCompact ? 122 : 126;
    const rHousesInner = isCompact ? 76 : 80;

    return (
      <svg
        viewBox="0 0 400 400"
        className={`w-full ${isCompact ? "max-w-[460px]" : "max-w-[620px]"} aspect-square text-foreground select-none mx-auto`}
      >
        {/* Background cosmic sphere */}
        <circle cx={cx} cy={cy} r={rOuter} className="fill-surface/40 stroke-border stroke-1" />

        {/* 12 Signs Outer Ring */}
        {ZODIAC_SIGNS.map((sign, idx) => {
          // In circular wheel: 0° Aries starts at 0° or relative to reference
          const startAngle = idx * 30;
          const endAngle = (idx + 1) * 30;
          const midAngle = idx * 30 + 15;
          const signSymbol = ZODIAC_SYMBOLS[idx];

          // House index
          const houseNum = ((idx - activeReferenceSignIndex + 12) % 12) + 1;
          const isCurrentMoonSign = currentMoon.signIndex === idx;
          const isChandrashtamaSign = houseNum === 8;
          const isFavorableSign = [1, 3, 6, 7, 10, 11].includes(houseNum);

          let signFill = "transparent";
          if (isCurrentMoonSign) {
            signFill = isChandrashtamaSign
              ? "rgba(245, 158, 11, 0.28)"
              : "rgba(217, 119, 6, 0.22)";
          } else if (isChandrashtamaSign) {
            signFill = "rgba(239, 68, 68, 0.12)";
          } else if (isFavorableSign) {
            signFill = "rgba(16, 185, 129, 0.08)";
          }

          const labelPos = polarToCartesian(cx, cy, (rOuter + rSignsInner) / 2, midAngle);

          return (
            <g key={`circ-sign-${idx}`} onClick={() => setSelectedHouse(houseNum)} className="cursor-pointer">
              <path
                d={describeArc(cx, cy, rSignsInner, rOuter, startAngle, endAngle)}
                fill={signFill}
                stroke="currentColor"
                strokeWidth={0.7}
                className="stroke-border"
              />
              <text
                x={labelPos.x}
                y={labelPos.y + 3.5}
                textAnchor="middle"
                className="text-[11.5px] font-bold fill-foreground"
              >
                {signSymbol} <tspan className="text-[8px] font-mono font-bold">{sign.slice(0, 3)}</tspan>
              </text>
            </g>
          );
        })}

        {/* 27 Nakshatra Inner Ring */}
        {NAKSHATRAS.map((nak, idx) => {
          const nakSpan = 360 / 27; // 13.333 deg
          const startAngle = idx * nakSpan;
          const endAngle = (idx + 1) * nakSpan;
          const midAngle = idx * nakSpan + nakSpan / 2;
          const isCurrentMoonNak = currentMoon.nakshatraIndex === idx;

          const labelPos = polarToCartesian(cx, cy, (rSignsInner + rNakshatraInner) / 2, midAngle);

          return (
            <g key={`circ-nak-${idx}`}>
              <path
                d={describeArc(cx, cy, rNakshatraInner, rSignsInner, startAngle, endAngle)}
                fill={isCurrentMoonNak ? "rgba(245, 158, 11, 0.25)" : "transparent"}
                stroke="currentColor"
                strokeWidth={0.5}
                className="stroke-border/70"
              />
              <text
                x={labelPos.x}
                y={labelPos.y + 2.5}
                textAnchor="middle"
                className={`text-[7px] font-bold font-mono select-none ${
                  isCurrentMoonNak ? "fill-amber-300" : "fill-foreground/70"
                }`}
              >
                {nak.name.slice(0, 3)}
              </text>
            </g>
          );
        })}

        {/* 12 House Sectors */}
        {Array.from({ length: 12 }, (_, hIdx) => {
          const houseNum = hIdx + 1;
          const signIdx = (activeReferenceSignIndex + hIdx) % 12;
          const startAngle = signIdx * 30;
          const endAngle = (signIdx + 1) * 30;
          const midAngle = signIdx * 30 + 15;
          const isCurrentMoonHouse = currentMoon.houseNumber === houseNum;
          const isChandrashtamaHouse = houseNum === 8;
          const isFavorableHouse = [1, 3, 6, 7, 10, 11].includes(houseNum);

          let houseFill = "transparent";
          if (isCurrentMoonHouse) {
            houseFill = isChandrashtamaHouse
              ? "rgba(245, 158, 11, 0.3)"
              : "rgba(217, 119, 6, 0.25)";
          } else if (isChandrashtamaHouse) {
            houseFill = "rgba(239, 68, 68, 0.12)";
          } else if (isFavorableHouse) {
            houseFill = "rgba(16, 185, 129, 0.08)";
          }

          const labelPos = polarToCartesian(cx, cy, (rNakshatraInner + rHousesInner) / 2, midAngle);

          return (
            <g key={`circ-house-${houseNum}`} onClick={() => setSelectedHouse(houseNum)} className="cursor-pointer">
              <path
                d={describeArc(cx, cy, rHousesInner, rNakshatraInner, startAngle, endAngle)}
                fill={houseFill}
                stroke="currentColor"
                strokeWidth={0.5}
                className="stroke-border/60"
              />
              <text
                x={labelPos.x}
                y={labelPos.y + 3}
                textAnchor="middle"
                className={`text-[9.5px] font-mono font-extrabold select-none ${
                  isChandrashtamaHouse
                    ? "fill-amber-400"
                    : isFavorableHouse
                    ? "fill-emerald-400"
                    : "fill-foreground/75"
                }`}
              >
                H{houseNum}
              </text>
            </g>
          );
        })}

        {/* Center Disc with Cosmic Symbol */}
        <circle cx={cx} cy={cy} r={rHousesInner} className="fill-surface stroke-border stroke-1" />
        <circle cx={cx} cy={cy} r={rHousesInner - 15} className="fill-surface-muted/40 stroke-primary/30 stroke-1 stroke-dasharray-2" />
        <text x={cx} y={cy - 6} textAnchor="middle" className="text-[10px] font-serif font-bold fill-foreground/80">
          Chandra
        </text>
        <text x={cx} y={cy + 8} textAnchor="middle" className="text-[7px] font-mono fill-accent font-semibold">
          {currentMoon.degreeFormatted}
        </text>

        {/* Plot Transiting Planets along continuous orbit */}
        {currentPlanets.map((planet, pIdx) => {
          const isMoon = planet.name === "Moon";
          // Angle in degrees on 360 circle
          const planetAngle = planet.longitude;
          const orbitR = isMoon ? rNakshatraInner - 8 : rHousesInner + 18 + (pIdx % 3) * 12;
          const pos = polarToCartesian(cx, cy, orbitR, planetAngle);

          if (isMoon) {
            return (
              <g key={`circ-planet-${planet.name}`}>
                {/* Radial pointer to exact degree */}
                <line
                  x1={cx}
                  y1={cy}
                  x2={polarToCartesian(cx, cy, rOuter, planetAngle).x}
                  y2={polarToCartesian(cx, cy, rOuter, planetAngle).y}
                  stroke="#f59e0b"
                  strokeWidth={1}
                  strokeDasharray="2,2"
                  opacity={0.6}
                />
                <circle cx={pos.x} cy={pos.y} r={10} className="fill-amber-500/30 animate-pulse stroke-accent stroke-1" />
                <circle cx={pos.x} cy={pos.y} r={6} className="fill-amber-400" />
                <text x={pos.x} y={pos.y + 2.5} textAnchor="middle" className="text-[7px] font-bold fill-black">
                  ☽
                </text>
              </g>
            );
          }

          return (
            <g key={`circ-planet-${planet.name}`}>
              <circle cx={pos.x} cy={pos.y} r={4.5} className="fill-surface stroke-border stroke-1" />
              <text x={pos.x} y={pos.y + 2.5} textAnchor="middle" className="text-[6.5px] font-mono fill-foreground/90 font-medium">
                {planet.name.slice(0, 2)}
              </text>
            </g>
          );
        })}
      </svg>
    );
  };

  // 2. North Indian Diamond Chart (300x300)
  const renderNorthIndian = (isCompact = false) => {
    return (
      <svg
        viewBox="0 0 300 300"
        className={`w-full ${isCompact ? "max-w-[360px]" : "max-w-[620px]"} aspect-square text-foreground select-none mx-auto`}
      >
        <rect x={0} y={0} width={300} height={300} fill="none" stroke="currentColor" strokeWidth={1.2} className="stroke-border" />
        <polygon points="150,0 300,150 150,300 0,150" fill="none" stroke="currentColor" strokeWidth={1} className="stroke-border" />
        <line x1={0} y1={0} x2={300} y2={300} stroke="currentColor" strokeWidth={0.8} className="stroke-border" />
        <line x1={300} y1={0} x2={0} y2={300} stroke="currentColor" strokeWidth={0.8} className="stroke-border" />

        {Array.from({ length: 12 }, (_, i) => i + 1).map((houseNum) => {
          const coords = NORTH_HOUSE_COORDS[houseNum];
          const signIdx = (activeReferenceSignIndex + houseNum - 1) % 12;
          const signSymbol = ZODIAC_SYMBOLS[signIdx];
          const isCurrentMoonHouse = currentMoon.houseNumber === houseNum;
          const isInspected = inspectedHouseNumber === houseNum;
          const isChandrashtamaHouse = houseNum === 8;
          const isFavorableHouse = [1, 3, 6, 7, 10, 11].includes(houseNum);
          const planetsInHouse = planetsByHouse.get(houseNum) ?? [];

          let houseFill = "transparent";
          if (isCurrentMoonHouse) {
            houseFill = isChandrashtamaHouse ? "rgba(245, 158, 11, 0.28)" : "rgba(217, 119, 6, 0.22)";
          } else if (isChandrashtamaHouse) {
            houseFill = "rgba(239, 68, 68, 0.12)";
          } else if (isFavorableHouse) {
            houseFill = "rgba(16, 185, 129, 0.08)";
          }

          if (isInspected) houseFill = "rgba(245, 158, 11, 0.35)";

          return (
            <g
              key={`north-house-${houseNum}`}
              onClick={() => setSelectedHouse(houseNum)}
              className="cursor-pointer transition-all duration-200"
            >
              <polygon
                points={coords.points}
                fill={houseFill}
                stroke={isCurrentMoonHouse ? "#f59e0b" : "none"}
                strokeWidth={isCurrentMoonHouse ? 1.5 : 0}
              />
              <text x={coords.labelX} y={coords.labelY - 14} textAnchor="middle" className="text-[10px] font-bold font-mono fill-foreground/75 select-none">
                {signSymbol} {signIdx + 1}
              </text>
              <text
                x={coords.labelX}
                y={coords.labelY - 24}
                textAnchor="middle"
                className={`text-[8.5px] font-bold uppercase select-none ${
                  isChandrashtamaHouse ? "fill-amber-400 font-extrabold" : isFavorableHouse ? "fill-emerald-400 font-bold" : "fill-foreground/50"
                }`}
              >
                H{houseNum} {isChandrashtamaHouse ? "⚠️" : ""}
              </text>

              {planetsInHouse.map((planet, pIdx) => {
                const isMoon = planet.name === "Moon";
                return (
                  <g key={planet.name} transform={`translate(${coords.labelX}, ${coords.labelY + pIdx * 12})`}>
                    {isMoon ? (
                      <g>
                        <circle cx={0} cy={-3} r={9} className="fill-accent/30 animate-pulse stroke-accent stroke-1" />
                        <text x={0} y={0} textAnchor="middle" className="text-[9.5px] font-bold fill-amber-300">
                          ☽ Mo
                        </text>
                      </g>
                    ) : (
                      <text x={0} y={0} textAnchor="middle" className="text-[8.5px] font-mono font-semibold fill-foreground/90">
                        {planet.symbol} {planet.name.slice(0, 2)}
                      </text>
                    )}
                  </g>
                );
              })}
            </g>
          );
        })}
      </svg>
    );
  };

  // 3. South Indian Fixed Grid Chart (400x400)
  const renderSouthIndian = (isCompact = false) => {
    return (
      <svg
        viewBox="0 0 400 400"
        className={`w-full ${isCompact ? "max-w-[360px]" : "max-w-[620px]"} aspect-square text-foreground select-none mx-auto`}
      >
        <rect x={0} y={0} width={400} height={400} fill="none" stroke="currentColor" strokeWidth={1.2} className="stroke-border" />

        {SOUTH_SIGN_GRID.map(({ signIndex, col, row }) => {
          const x = col * 100;
          const y = row * 100;
          const signName = ZODIAC_SIGNS[signIndex];
          const signSymbol = ZODIAC_SYMBOLS[signIndex];
          const houseNum = ((signIndex - activeReferenceSignIndex + 12) % 12) + 1;
          const isCurrentMoonHouse = currentMoon.houseNumber === houseNum;
          const isInspected = inspectedHouseNumber === houseNum;
          const isChandrashtamaHouse = houseNum === 8;
          const isFavorableHouse = [1, 3, 6, 7, 10, 11].includes(houseNum);
          const planetsInHouse = planetsByHouse.get(houseNum) ?? [];

          let cellFill = "transparent";
          if (isCurrentMoonHouse) {
            cellFill = isChandrashtamaHouse ? "rgba(245, 158, 11, 0.28)" : "rgba(217, 119, 6, 0.22)";
          } else if (isChandrashtamaHouse) {
            cellFill = "rgba(239, 68, 68, 0.12)";
          } else if (isFavorableHouse) {
            cellFill = "rgba(16, 185, 129, 0.08)";
          }

          if (isInspected) cellFill = "rgba(245, 158, 11, 0.35)";

          return (
            <g key={`south-sign-${signIndex}`} onClick={() => setSelectedHouse(houseNum)} className="cursor-pointer">
              <rect
                x={x}
                y={y}
                width={100}
                height={100}
                fill={cellFill}
                stroke="currentColor"
                strokeWidth={0.8}
                className={isCurrentMoonHouse ? "stroke-accent stroke-2" : "stroke-border"}
              />
              <text x={x + 6} y={y + 14} className="text-[10px] font-bold font-mono fill-foreground/80">
                {signSymbol} {signName.slice(0, 3)}
              </text>
              <text
                x={x + 94}
                y={y + 14}
                textAnchor="end"
                className={`text-[8.5px] font-mono font-bold ${
                  isChandrashtamaHouse ? "fill-amber-400 font-extrabold" : isFavorableHouse ? "fill-emerald-400 font-bold" : "fill-foreground/50"
                }`}
              >
                H{houseNum} {isChandrashtamaHouse ? "⚠️" : ""}
              </text>

              <g transform={`translate(${x + 50}, ${y + 35})`}>
                {planetsInHouse.map((planet, pIdx) => {
                  const isMoon = planet.name === "Moon";
                  return (
                    <g key={planet.name} transform={`translate(0, ${pIdx * 13})`}>
                      {isMoon ? (
                        <g>
                          <circle cx={0} cy={-3} r={9} className="fill-accent/30 animate-pulse stroke-accent stroke-1" />
                          <text x={0} y={0} textAnchor="middle" className="text-[9.5px] font-bold fill-amber-300">
                            ☽ Mo
                          </text>
                        </g>
                      ) : (
                        <text x={0} y={0} textAnchor="middle" className="text-[8.5px] font-mono font-semibold fill-foreground/85">
                          {planet.symbol} {planet.name.slice(0, 2)}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>
            </g>
          );
        })}

        {/* Central Hollow Area */}
        <rect x={100} y={100} width={200} height={200} fill="rgba(0,0,0,0.15)" stroke="currentColor" strokeWidth={0.8} className="stroke-border" />
        <text x={200} y={190} textAnchor="middle" className="text-xs font-serif font-bold fill-foreground/80 tracking-wide">
          CoffeeWithAstro
        </text>
        <text x={200} y={210} textAnchor="middle" className="text-[10px] font-mono fill-accent font-semibold">
          Chandra Gochar
        </text>
      </svg>
    );
  };

  return (
    <div className="flex flex-col gap-6" data-testid="moon-transit-chart">
      {/* Top Banner & Control Ribbon */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-5 rounded-2xl border border-border/70 bg-surface/60 backdrop-blur-xl">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <span className="text-xl">🌙</span>
            <h2 className="font-serif text-2xl font-bold tracking-tight text-foreground">
              Vedic Moon Transit Explorer
            </h2>
            <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded border border-primary/30 bg-primary/10 text-primary">
              All 3 Chart Views
            </span>
          </div>
          <p className="text-xs text-foreground/70 max-w-xl">
            Simulate and track Moon's motion across Circular Wheel, North Indian Diamond, and South Indian Grid simultaneously.
          </p>
        </div>

        {/* View & Reference Selectors */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Chart View Layout Selector */}
          <div className="flex items-center rounded-xl border border-border bg-surface p-1 text-xs font-medium">
            <button
              type="button"
              onClick={() => setChartView("allThree")}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                chartView === "allThree"
                  ? "bg-primary text-white shadow-sm font-semibold"
                  : "text-foreground/70 hover:text-foreground"
              }`}
            >
              ✦ All 3 Together
            </button>
            <button
              type="button"
              onClick={() => setChartView("circular")}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                chartView === "circular"
                  ? "bg-primary text-white shadow-sm font-semibold"
                  : "text-foreground/70 hover:text-foreground"
              }`}
            >
              Circular Wheel
            </button>
            <button
              type="button"
              onClick={() => setChartView("north")}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                chartView === "north"
                  ? "bg-primary text-white shadow-sm font-semibold"
                  : "text-foreground/70 hover:text-foreground"
              }`}
            >
              North Indian
            </button>
            <button
              type="button"
              onClick={() => setChartView("south")}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                chartView === "south"
                  ? "bg-primary text-white shadow-sm font-semibold"
                  : "text-foreground/70 hover:text-foreground"
              }`}
            >
              South Indian
            </button>
          </div>

          {/* Reference Frame Selector */}
          <div className="flex items-center rounded-xl border border-border bg-surface p-1 text-xs font-medium">
            <button
              type="button"
              onClick={() => setReferenceFrame("moon")}
              title="From Natal Moon Sign (Classical Gochar standard)"
              className={`px-3 py-1.5 rounded-lg transition-all ${
                referenceFrame === "moon"
                  ? "bg-accent/20 text-accent font-semibold border border-accent/40"
                  : "text-foreground/70 hover:text-foreground"
              }`}
            >
              From Moon (Chandra)
            </button>
            <button
              type="button"
              onClick={() => setReferenceFrame("lagna")}
              title="From Natal Ascendant (Lagna)"
              className={`px-3 py-1.5 rounded-lg transition-all ${
                referenceFrame === "lagna"
                  ? "bg-accent/20 text-accent font-semibold border border-accent/40"
                  : "text-foreground/70 hover:text-foreground"
              }`}
            >
              From Lagna
            </button>
            <button
              type="button"
              onClick={() => setReferenceFrame("natural")}
              title="Natural Zodiac (Aries = House 1)"
              className={`px-3 py-1.5 rounded-lg transition-all ${
                referenceFrame === "natural"
                  ? "bg-accent/20 text-accent font-semibold border border-accent/40"
                  : "text-foreground/70 hover:text-foreground"
              }`}
            >
              Natural Sky
            </button>
          </div>

          {/* Motion Mode Selector */}
          <div className="flex items-center rounded-xl border border-border bg-surface p-1 text-xs font-medium">
            <button
              type="button"
              onClick={() => {
                setMotionMode("continuous");
                setIsPlaying(false);
              }}
              className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
                motionMode === "continuous"
                  ? "bg-primary text-white shadow-sm font-semibold"
                  : "text-foreground/70 hover:text-foreground"
              }`}
            >
              <span>〰️</span>
              <span>Continuous Motion</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMotionMode("houseJump");
                setIsPlaying(false);
              }}
              className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
                motionMode === "houseJump"
                  ? "bg-primary text-white shadow-sm font-semibold"
                  : "text-foreground/70 hover:text-foreground"
              }`}
            >
              <span>⏭️</span>
              <span>House Jump</span>
            </button>
          </div>
        </div>
      </div>

      {/* Date Range & Interactive Scrubber Console */}
      <div className="flex flex-col gap-4 p-5 rounded-2xl border border-border/70 bg-surface/50 backdrop-blur-md">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-foreground/60 mr-1">Date Range:</span>
            {PRESET_RANGES.map((preset) => (
              <button
                key={preset.days}
                type="button"
                onClick={() => setRangeDays(preset.days)}
                className={`px-3 py-1 rounded-lg text-xs font-medium transition-all ${
                  rangeDays === preset.days
                    ? "bg-primary/20 border border-primary/50 text-primary font-semibold"
                    : "border border-border/60 bg-surface/70 text-foreground/70 hover:text-foreground"
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleResetToNow}
              className="px-3 py-1 rounded-lg border border-accent/40 bg-accent/10 text-xs font-semibold text-accent hover:bg-accent/20 transition-all"
            >
              ✦ Reset to Today
            </button>
            <div className="text-xs font-mono text-foreground/60">
              <span>{formatDateTime(startDate)}</span>
              <span className="mx-1.5">→</span>
              <span>{formatDateTime(endDate)}</span>
            </div>
          </div>
        </div>

        {/* Playback Controls & Scrubber */}
        <div className="flex flex-col md:flex-row items-center gap-4 pt-2 border-t border-border/40">
          <div className="flex items-center gap-2 shrink-0">
            {motionMode === "houseJump" ? (
              <>
                <button
                  type="button"
                  onClick={() => stepHouse(-1)}
                  className="px-3 py-1.5 rounded-xl border border-border bg-surface text-xs font-semibold hover:border-primary/50 text-foreground transition-all"
                >
                  ◄◄ Prev House
                </button>
                <button
                  type="button"
                  onClick={() => stepTime(-24)}
                  className="px-2.5 py-1.5 rounded-xl border border-border bg-surface text-xs font-medium hover:border-primary/50 text-foreground/80 transition-all"
                >
                  -1D
                </button>
                <button
                  type="button"
                  onClick={() => stepTime(24)}
                  className="px-2.5 py-1.5 rounded-xl border border-border bg-surface text-xs font-medium hover:border-primary/50 text-foreground/80 transition-all"
                >
                  +1D
                </button>
                <button
                  type="button"
                  onClick={() => stepHouse(1)}
                  className="px-3 py-1.5 rounded-xl border border-border bg-surface text-xs font-semibold hover:border-primary/50 text-foreground transition-all"
                >
                  Next House ►►
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setIsPlaying((p) => !p)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-all shadow-md flex items-center gap-1.5 ${
                    isPlaying
                      ? "bg-amber-600 text-white hover:bg-amber-500 shadow-amber-600/30"
                      : "bg-primary text-white hover:bg-primary/90 shadow-primary/30"
                  }`}
                >
                  <span>{isPlaying ? "⏸ Pause" : "▶ Play Motion"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => stepTime(-1)}
                  className="p-1.5 px-2 rounded-lg border border-border bg-surface text-xs hover:border-primary/50 text-foreground/80"
                >
                  -1h
                </button>
                <button
                  type="button"
                  onClick={() => stepTime(1)}
                  className="p-1.5 px-2 rounded-lg border border-border bg-surface text-xs hover:border-primary/50 text-foreground/80"
                >
                  +1h
                </button>

                <select
                  aria-label="Simulation speed"
                  value={playSpeed}
                  onChange={(e) => setPlaySpeed(Number(e.target.value))}
                  className="rounded-lg border border-border bg-surface px-2 py-1 text-xs font-medium text-foreground"
                >
                  {SPEED_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      Speed: {opt.label}
                    </option>
                  ))}
                </select>
              </>
            )}
          </div>

          <div className="flex-1 w-full flex items-center gap-3">
            <input
              type="range"
              min={0}
              max={100}
              step={0.1}
              value={progressPct}
              onChange={(e) => handleScrubberChange(Number(e.target.value))}
              className="w-full accent-primary h-2 bg-surface-muted rounded-lg appearance-none cursor-pointer"
            />
          </div>

          <div className="shrink-0 flex items-center gap-2 rounded-xl border border-primary/30 bg-surface px-3 py-1.5 shadow-sm">
            <span className="h-2 w-2 rounded-full bg-accent animate-pulse" />
            <div className="flex flex-col text-right">
              <span className="text-[10px] uppercase font-bold text-foreground/50">
                Simulated Moment
              </span>
              <span className="font-mono text-xs font-bold text-foreground tabular-nums">
                {formatDateTime(simulatedTime)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Charts Arena: All Three Together OR Spotlight Single View */}
      {chartView === "allThree" ? (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Chart 1: Circular Zodiac Wheel */}
            <div className="p-4 rounded-2xl border border-border/70 bg-surface/60 backdrop-blur-xl flex flex-col gap-2">
              <div className="flex items-center justify-between border-b border-border/40 pb-2">
                <span className="text-xs font-bold uppercase tracking-wider text-accent">
                  1. Circular Zodiac Wheel
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-foreground/60 font-mono">360° Nakshatras</span>
                  <button
                    type="button"
                    onClick={() => setChartView("circular")}
                    className="text-[11px] font-semibold text-primary hover:underline inline-flex items-center gap-0.5"
                    title="Focus and enlarge Circular Wheel"
                  >
                    ⛶ Expand
                  </button>
                </div>
              </div>
              <div className="py-2">{renderCircularWheel(true)}</div>
            </div>

            {/* Chart 2: North Indian Diamond */}
            <div className="p-4 rounded-2xl border border-border/70 bg-surface/60 backdrop-blur-xl flex flex-col gap-2">
              <div className="flex items-center justify-between border-b border-border/40 pb-2">
                <span className="text-xs font-bold uppercase tracking-wider text-accent">
                  2. North Indian Diamond
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-foreground/60 font-mono">Fixed Houses</span>
                  <button
                    type="button"
                    onClick={() => setChartView("north")}
                    className="text-[11px] font-semibold text-primary hover:underline inline-flex items-center gap-0.5"
                    title="Focus and enlarge North Indian Diamond"
                  >
                    ⛶ Expand
                  </button>
                </div>
              </div>
              <div className="py-2">{renderNorthIndian(true)}</div>
            </div>

            {/* Chart 3: South Indian Grid */}
            <div className="p-4 rounded-2xl border border-border/70 bg-surface/60 backdrop-blur-xl flex flex-col gap-2">
              <div className="flex items-center justify-between border-b border-border/40 pb-2">
                <span className="text-xs font-bold uppercase tracking-wider text-accent">
                  3. South Indian Grid
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-foreground/60 font-mono">Fixed Signs</span>
                  <button
                    type="button"
                    onClick={() => setChartView("south")}
                    className="text-[11px] font-semibold text-primary hover:underline inline-flex items-center gap-0.5"
                    title="Focus and enlarge South Indian Grid"
                  >
                    ⛶ Expand
                  </button>
                </div>
              </div>
              <div className="py-2">{renderSouthIndian(true)}</div>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 p-6 rounded-2xl border border-border/70 bg-surface/60 backdrop-blur-xl flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-foreground">
                {chartView === "circular"
                  ? "Circular Zodiac Wheel (360°)"
                  : chartView === "north"
                  ? "North Indian Diamond Chart"
                  : "South Indian Sign Chart"}
              </span>
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-3 text-[11px] text-foreground/70">
                  <span className="flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded bg-emerald-500/30 border border-emerald-500" />
                    <span>Shubha</span>
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded bg-amber-500/30 border border-amber-500" />
                    <span>Chandrashtama</span>
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setIsExpanded(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 py-1 text-xs font-semibold text-foreground/80 hover:text-foreground hover:border-primary/50 transition-all shadow-sm"
                  title="Fullscreen View"
                  aria-label="Expand Moon Transit Chart"
                  data-testid="expand-moon-chart-button"
                >
                  <svg className="w-3.5 h-3.5 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 3.75v4.5m0-4.5h4.5m-4.5 0L9 9M3.75 20.25v-4.5m0 4.5h4.5m-4.5 0L9 15M20.25 3.75h-4.5m4.5 0v4.5m0-4.5L15 9m5.25 11.25h-4.5m4.5 0v-4.5m0 4.5L15 15" />
                  </svg>
                  <span>Expand</span>
                </button>
              </div>
            </div>

            <div className="py-2">
              {chartView === "circular" && renderCircularWheel(false)}
              {chartView === "north" && renderNorthIndian(false)}
              {chartView === "south" && renderSouthIndian(false)}
            </div>
          </div>

          <div className="lg:col-span-4 flex flex-col gap-4">
            {/* Live Coordinates HUD */}
            <div className="p-5 rounded-2xl border border-primary/40 bg-surface/70 backdrop-blur-xl shadow-lg shadow-primary/10 flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-accent/20 text-base shadow-sm">
                    ☽
                  </span>
                  <div>
                    <h3 className="font-serif text-lg font-bold text-foreground">
                      Transiting Moon (Chandra)
                    </h3>
                    <span className="text-xs text-foreground/60">Live Coordinates</span>
                  </div>
                </div>

                {currentMoon.isChandrashtama ? (
                  <span className="rounded-full border border-amber-500 bg-amber-500/20 px-3 py-1 text-xs font-bold text-amber-400 animate-pulse flex items-center gap-1">
                    <span>⚠️</span> Chandrashtama
                  </span>
                ) : (
                  <span className="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 text-xs font-bold text-emerald-400 flex items-center gap-1">
                    <span>✓</span> Shubha Transit
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-border/40">
                <div className="flex flex-col gap-0.5">
                  <span className="text-[10px] uppercase font-bold text-foreground/50">Zodiac Sign</span>
                  <span className="text-sm font-bold text-foreground flex items-center gap-1.5">
                    <span className="text-accent">{ZODIAC_SYMBOLS[currentMoon.signIndex]}</span>
                    <span>{currentMoon.signName}</span>
                  </span>
                  <span className="text-[11px] text-foreground/60">Ruler: {currentMoon.signLord}</span>
                </div>

                <div className="flex flex-col gap-0.5">
                  <span className="text-[10px] uppercase font-bold text-foreground/50">Exact Degree</span>
                  <span className="text-sm font-mono font-bold text-foreground tabular-nums">
                    {currentMoon.degreeFormatted}
                  </span>
                  <span className="text-[11px] text-foreground/60">Total: {currentMoon.longitude.toFixed(2)}°</span>
                </div>

                <div className="flex flex-col gap-0.5">
                  <span className="text-[10px] uppercase font-bold text-foreground/50">Nakshatra</span>
                  <span className="text-sm font-semibold text-foreground">{currentMoon.nakshatraName}</span>
                  <span className="text-[11px] text-foreground/60">Pada {currentMoon.pada} · Lord {currentMoon.nakshatraLord}</span>
                </div>

                <div className="flex flex-col gap-0.5">
                  <span className="text-[10px] uppercase font-bold text-foreground/50">Phase & Tithi</span>
                  <span className="text-sm font-semibold text-foreground">{currentMoon.phaseName}</span>
                  <span className="text-[11px] text-foreground/60">{currentMoon.illuminationPct}% Lit · {currentMoon.paksha} {currentMoon.tithiName}</span>
                </div>
              </div>
            </div>

            {/* Gochar Influence Card */}
            <div className="p-5 rounded-2xl border border-border/70 bg-surface/60 backdrop-blur-xl flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase font-bold tracking-wider text-accent">
                  Classical Vedic Transit Interpretation
                </span>
                <span className="text-xs font-mono font-bold text-foreground">
                  House {inspectedHouseNumber} from{" "}
                  {referenceFrame === "moon" ? "Natal Moon" : referenceFrame === "lagna" ? "Ascendant" : "Aries"}
                </span>
              </div>

              <h4 className="font-serif text-base font-bold text-foreground">
                {inspectedHouseRule.title}
              </h4>
              <p className="text-xs sm:text-sm text-foreground/80 leading-relaxed">
                {inspectedHouseRule.summary}
              </p>

              <div className="mt-2 p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 flex items-start gap-2.5">
                <span className="text-lg">☕</span>
                <div className="flex flex-col">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-amber-500">
                    Recommended Coffee Ritual
                  </span>
                  <span className="text-xs text-foreground font-medium mt-0.5">
                    {inspectedHouseRule.coffeeRecommendation}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Telemetry Strip when viewing All Three */}
      {chartView === "allThree" && (
        <div className="p-5 rounded-2xl border border-primary/40 bg-surface/70 backdrop-blur-xl shadow-lg shadow-primary/10 grid grid-cols-1 md:grid-cols-4 gap-4 items-center">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent/20 text-lg shadow-sm">
              ☽
            </span>
            <div className="flex flex-col">
              <span className="text-[10px] uppercase font-bold text-foreground/50">Moon Position</span>
              <span className="text-sm font-bold text-foreground">
                {currentMoon.signName} {currentMoon.degreeFormatted}
              </span>
              <span className="text-[11px] text-foreground/60">{currentMoon.nakshatraName} Pada {currentMoon.pada}</span>
            </div>
          </div>

          <div className="flex flex-col">
            <span className="text-[10px] uppercase font-bold text-foreground/50">House & Gochar</span>
            <span className="text-sm font-bold text-foreground">
              House {currentMoon.houseNumber} from {referenceFrame === "moon" ? "Moon" : "Lagna"}
            </span>
            {currentMoon.isChandrashtama ? (
              <span className="text-xs font-bold text-amber-400">⚠️ Chandrashtama Active</span>
            ) : (
              <span className="text-xs font-semibold text-emerald-400">✓ Shubha Gochar Transit</span>
            )}
          </div>

          <div className="flex flex-col">
            <span className="text-[10px] uppercase font-bold text-foreground/50">Lunar Phase</span>
            <span className="text-sm font-semibold text-foreground">
              {currentMoon.phaseName} ({currentMoon.illuminationPct}%)
            </span>
            <span className="text-[11px] text-foreground/60">{currentMoon.paksha} {currentMoon.tithiName}</span>
          </div>

          <div className="flex flex-col p-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10">
            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-500">
              ☕ Coffee Pairing
            </span>
            <span className="text-xs text-foreground font-medium mt-0.5 line-clamp-2">
              {inspectedHouseRule.coffeeRecommendation}
            </span>
          </div>
        </div>
      )}

      {/* Bottom Exploration Tabs: Ingress Schedule / Ephemeris / Classical Rules */}
      <div className="flex flex-col gap-4 p-5 rounded-2xl border border-border/70 bg-surface/50 backdrop-blur-md">
        <div className="flex items-center justify-between border-b border-border/50 pb-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab("jumpTable")}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                activeTab === "jumpTable"
                  ? "bg-primary text-white shadow-sm"
                  : "text-foreground/70 hover:text-foreground hover:bg-surface"
              }`}
            >
              📅 House Ingress Schedule ({ingressSchedule.length} Sign Jumps)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("ephemeris")}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                activeTab === "ephemeris"
                  ? "bg-primary text-white shadow-sm"
                  : "text-foreground/70 hover:text-foreground hover:bg-surface"
              }`}
            >
              🪐 Live 9-Graha Ephemeris
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("rules")}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                activeTab === "rules"
                  ? "bg-primary text-white shadow-sm"
                  : "text-foreground/70 hover:text-foreground hover:bg-surface"
              }`}
            >
              📜 Classical Gochar Rules Guide
            </button>
          </div>
        </div>

        {/* Tab 1: Ingress Schedule */}
        {activeTab === "jumpTable" && (
          <div className="flex flex-col gap-3">
            <p className="text-xs text-foreground/70">
              Complete schedule of Moon's ingress into each zodiac sign across the selected date range. Click <strong>"Jump to House"</strong> on any row to align the charts instantly.
            </p>

            <div className="overflow-x-auto rounded-xl border border-border/60">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border/60 bg-surface text-foreground/60 uppercase font-mono text-[10px]">
                    <th className="py-2.5 px-4">Ingress Date & Time</th>
                    <th className="py-2.5 px-4">Sign (Rashi)</th>
                    <th className="py-2.5 px-4">House Placement</th>
                    <th className="py-2.5 px-4">Duration</th>
                    <th className="py-2.5 px-4">Gochar Quality</th>
                    <th className="py-2.5 px-4">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40 font-mono">
                  {ingressSchedule.map((item) => {
                    const isChandrashtama = item.isChandrashtama;
                    const isFavorable = item.gocharQuality === "auspicious";

                    return (
                      <tr
                        key={item.id}
                        className={`hover:bg-surface/80 transition-colors ${
                          isChandrashtama
                            ? "bg-amber-500/10"
                            : isFavorable
                            ? "bg-emerald-500/5"
                            : ""
                        }`}
                      >
                        <td className="py-3 px-4 font-semibold text-foreground">
                          {formatDateTime(item.ingressTime)}
                        </td>
                        <td className="py-3 px-4 font-sans text-foreground">
                          <span className="font-semibold">{item.signName}</span>{" "}
                          <span className="text-foreground/50">({ZODIAC_SYMBOLS[item.signIndex]})</span>
                        </td>
                        <td className="py-3 px-4">
                          <span className="font-bold text-foreground">
                            House {item.houseFromMoon}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-foreground/70">
                          ~{item.durationHours} hrs
                        </td>
                        <td className="py-3 px-4 font-sans">
                          {isChandrashtama ? (
                            <span className="inline-flex items-center gap-1 font-bold text-amber-400">
                              <span>⚠️</span> Chandrashtama
                            </span>
                          ) : isFavorable ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-emerald-400">
                              <span>✓</span> Favorable (Shubha)
                            </span>
                          ) : (
                            <span className="text-foreground/60 font-medium">
                              Neutral (Madhyama)
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 font-sans">
                          <button
                            type="button"
                            onClick={() => jumpToIngress(item)}
                            className="px-3 py-1 rounded-lg border border-primary/40 bg-primary/10 text-[11px] font-semibold text-primary hover:bg-primary hover:text-white transition-all"
                          >
                            Jump to House →
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab 2: Live 9-Graha Ephemeris */}
        {activeTab === "ephemeris" && (
          <div className="flex flex-col gap-3">
            <p className="text-xs text-foreground/70">
              Planetary coordinates for the simulated timestamp ({formatDateTime(simulatedTime)}) calculated in Sidereal Lahiri.
            </p>

            <div className="overflow-x-auto rounded-xl border border-border/60">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border/60 bg-surface text-foreground/60 uppercase font-mono text-[10px]">
                    <th className="py-2.5 px-4">Graha (Body)</th>
                    <th className="py-2.5 px-4">Sign (Rashi)</th>
                    <th className="py-2.5 px-4">Degree in Sign</th>
                    <th className="py-2.5 px-4">Nakshatra & Pada</th>
                    <th className="py-2.5 px-4">Daily Speed</th>
                    <th className="py-2.5 px-4">Motion</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40 font-mono">
                  {currentPlanets.map((planet) => {
                    const isMoon = planet.name === "Moon";
                    return (
                      <tr
                        key={planet.name}
                        className={`hover:bg-surface/80 transition-colors ${
                          isMoon ? "bg-accent/10 font-bold" : ""
                        }`}
                      >
                        <td className="py-2.5 px-4 font-sans text-foreground flex items-center gap-2">
                          <span className="text-base text-accent">{planet.symbol}</span>
                          <span className="font-semibold">{planet.name}</span>
                          {isMoon && (
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-accent/20 text-accent font-bold">
                              Tracked
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 font-sans text-foreground">
                          {planet.signName} ({ZODIAC_SYMBOLS[planet.signIndex]})
                        </td>
                        <td className="py-2.5 px-4 tabular-nums text-foreground">
                          {planet.degreeFormatted}
                        </td>
                        <td className="py-2.5 px-4 font-sans text-foreground/80">
                          {planet.nakshatraName} (Pada {planet.pada})
                        </td>
                        <td className="py-2.5 px-4 tabular-nums text-foreground/70">
                          {planet.speed.toFixed(2)}°/day
                        </td>
                        <td className="py-2.5 px-4 font-sans">
                          {planet.isRetrograde ? (
                            <span className="text-danger font-semibold">Retrograde (R)</span>
                          ) : (
                            <span className="text-success font-semibold">Direct</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab 3: Classical Gochar Rules Guide */}
        {activeTab === "rules" && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {Object.entries(MOON_GOCHAR_RULES).map(([houseStr, rule]) => {
              const hNum = Number(houseStr);
              const isChandra = hNum === 8;
              const isShubha = rule.quality === "auspicious";

              return (
                <div
                  key={houseStr}
                  className={`p-4 rounded-xl border flex flex-col gap-2 ${
                    isChandra
                      ? "border-amber-500/50 bg-amber-500/10"
                      : isShubha
                      ? "border-emerald-500/30 bg-emerald-500/5"
                      : "border-border/60 bg-surface/50"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-foreground">
                      {rule.title}
                    </span>
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded ${
                        isChandra
                          ? "bg-amber-500/20 text-amber-400"
                          : isShubha
                          ? "bg-emerald-500/20 text-emerald-400"
                          : "bg-surface-muted text-foreground/60"
                      }`}
                    >
                      {rule.quality.toUpperCase()}
                    </span>
                  </div>

                  <p className="text-xs text-foreground/75 leading-relaxed">
                    {rule.summary}
                  </p>

                  <div className="text-[11px] text-foreground/60 pt-2 border-t border-border/30">
                    <span className="text-accent">☕ Ritual:</span> {rule.coffeeRecommendation}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <ChartExpandModal
        isOpen={isExpanded}
        onClose={() => setIsExpanded(false)}
        title={
          chartView === "circular"
            ? "Expanded Circular Zodiac Wheel"
            : chartView === "north"
            ? "Expanded North Indian Diamond Chart"
            : chartView === "south"
            ? "Expanded South Indian Grid Chart"
            : "Expanded Moon Transit Simulator"
        }
        subtitle={`Simulated for ${formatDateTime(simulatedTime)} • Speed: ${playSpeed}x`}
        controls={
          <div className="flex items-center rounded-xl border border-border bg-surface p-1 text-xs font-medium">
            <button
              type="button"
              onClick={() => setChartView("circular")}
              className={`px-2.5 py-1 rounded-lg transition-all ${
                chartView === "circular"
                  ? "bg-primary text-white shadow-sm font-semibold"
                  : "text-foreground/70 hover:text-foreground"
              }`}
            >
              Circular
            </button>
            <button
              type="button"
              onClick={() => setChartView("north")}
              className={`px-2.5 py-1 rounded-lg transition-all ${
                chartView === "north"
                  ? "bg-primary text-white shadow-sm font-semibold"
                  : "text-foreground/70 hover:text-foreground"
              }`}
            >
              North
            </button>
            <button
              type="button"
              onClick={() => setChartView("south")}
              className={`px-2.5 py-1 rounded-lg transition-all ${
                chartView === "south"
                  ? "bg-primary text-white shadow-sm font-semibold"
                  : "text-foreground/70 hover:text-foreground"
              }`}
            >
              South
            </button>
          </div>
        }
        inspector={
          <div className="flex flex-col gap-4">
            <div className="p-5 rounded-2xl border border-primary/40 bg-surface/70 backdrop-blur-xl shadow-lg shadow-primary/10 flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-accent/20 text-base shadow-sm">
                    ☽
                  </span>
                  <div>
                    <h3 className="font-serif text-lg font-bold text-foreground">
                      Transiting Moon
                    </h3>
                    <span className="text-xs text-foreground/60">Live Coordinates</span>
                  </div>
                </div>

                {currentMoon.isChandrashtama ? (
                  <span className="rounded-full border border-amber-500 bg-amber-500/20 px-3 py-1 text-xs font-bold text-amber-400 animate-pulse flex items-center gap-1">
                    <span>⚠️</span> Chandrashtama
                  </span>
                ) : (
                  <span className="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 text-xs font-bold text-emerald-400 flex items-center gap-1">
                    <span>✓</span> Shubha Transit
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-border/40 text-xs">
                <div>
                  <span className="text-[10px] uppercase font-bold text-foreground/50">Zodiac Sign</span>
                  <p className="font-bold text-foreground text-sm">{currentMoon.signName} ({currentMoon.degreeInSign.toFixed(2)}°)</p>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-foreground/50">House from {referenceFrame === "moon" ? "Moon" : "Lagna"}</span>
                  <p className="font-bold text-accent text-sm">House {currentMoon.houseNumber}</p>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-foreground/50">Nakshatra</span>
                  <p className="font-bold text-foreground text-sm">{currentMoon.nakshatraName} (Pada {currentMoon.pada})</p>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-foreground/50">Lord</span>
                  <p className="font-bold text-foreground text-sm">{currentMoon.nakshatraLord}</p>
                </div>
              </div>
            </div>

            {/* Quick Transport Controls in Modal */}
            <div className="p-4 rounded-2xl border border-border/60 bg-surface/60 flex flex-col gap-3">
              <span className="text-xs font-bold uppercase tracking-wider text-primary">Transport Controls</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsPlaying((p) => !p)}
                  className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all shadow-md flex items-center justify-center gap-1.5 ${
                    isPlaying
                      ? "bg-amber-600 text-white hover:bg-amber-500 shadow-amber-600/30"
                      : "bg-primary text-white hover:bg-primary/90 shadow-primary/30"
                  }`}
                >
                  <span>{isPlaying ? "⏸ Pause" : "▶ Play Motion"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => stepTime(-1)}
                  className="p-2 px-3 rounded-xl border border-border bg-surface text-xs font-semibold hover:border-primary/50 text-foreground"
                >
                  -1h
                </button>
                <button
                  type="button"
                  onClick={() => stepTime(1)}
                  className="p-2 px-3 rounded-xl border border-border bg-surface text-xs font-semibold hover:border-primary/50 text-foreground"
                >
                  +1h
                </button>
              </div>

              <input
                type="range"
                min={0}
                max={100}
                step={0.1}
                value={progressPct}
                onChange={(e) => handleScrubberChange(Number(e.target.value))}
                className="w-full accent-primary h-2 bg-surface-muted rounded-lg appearance-none cursor-pointer mt-1"
              />
            </div>
          </div>
        }
      >
        {chartView === "north"
          ? renderNorthIndian(false)
          : chartView === "south"
          ? renderSouthIndian(false)
          : renderCircularWheel(false)}
      </ChartExpandModal>
    </div>
  );
}
