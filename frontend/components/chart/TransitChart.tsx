"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import {
  calculateMoonIngressSchedule,
  calculateTransitingPlanets,
  HouseIngressEvent,
  MOON_GOCHAR_RULES,
  ZODIAC_SIGNS,
  ZODIAC_SYMBOLS,
} from "@/lib/moon-transit-engine";
import {
  computeTransitAnalytics,
  extractNatalBaselines,
  planetKey,
  type TransitLens,
  type TransitPlanetKey,
} from "@/lib/transit-lenses";
import { applySnapshotToPositions, snapshotTimestamp } from "@/lib/transit-snapshot";
import { useTransitSnapshot } from "@/hooks/useTransitSnapshot";
import { ChartExpandModal } from "@/components/chart/ChartExpandModal";
import { TransitCircularWheel } from "@/components/chart/transit/TransitCircularWheel";
import { TransitFeed } from "@/components/chart/transit/TransitFeed";
import { TransitNorthChart } from "@/components/chart/transit/TransitNorthChart";
import { TransitSouthChart } from "@/components/chart/transit/TransitSouthChart";
import {
  anchorSignIndex,
  houseInLens,
  type TransitRenderProps,
  chandrashtamaHouseFor,
} from "@/components/chart/transit/geometry";
import type { ChartData, HouseSystem } from "@/types/chart";

export interface TransitChartProps {
  natalChart?: ChartData | null;
  kundliId: string;
  houseSystem?: HouseSystem;
}

type MotionMode = "continuous" | "houseJump";
type ChartViewType = "allThree" | "circular" | "north" | "south";

const LENS_OPTIONS: { id: TransitLens; label: string; hint: string }[] = [
  { id: "lagna", label: "Outer Reality (Lagna)", hint: "Physical, external effects: House 1 is your Ascendant sign" },
  { id: "moon", label: "Inner Mindscape (Moon)", hint: "Emotional, internal effects: House 1 is your natal Moon sign" },
];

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

export function TransitChart({ natalChart, kundliId, houseSystem = "P" }: TransitChartProps) {
  const baselines = useMemo(() => extractNatalBaselines(natalChart), [natalChart]);

  // View states. Everything below `viewMode` lives here, in the parent, so a
  // lens or chart-style change never touches the simulation clock.
  const [chartView, setChartView] = useState<ChartViewType>("allThree");
  const [viewMode, setViewMode] = useState<TransitLens>("moon");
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

  // House 1 anchors to the lens' natal sign
  const activeReferenceSignIndex = anchorSignIndex(viewMode, baselines);
  // House (1-12) a sign holds in the active lens.
  const houseOfSign = (signIndex: number) => ((signIndex - activeReferenceSignIndex + 12) % 12) + 1;

  // Ingress schedule across date range. Gochar quality and Chandrashtama are
  // classical rules counted from the natal Moon, so the schedule is always
  // anchored there; the lens house is derived per row for display.
  const ingressSchedule = useMemo(() => {
    return calculateMoonIngressSchedule(startDate, endDate, baselines.moonSignIndex);
  }, [startDate, endDate, baselines.moonSignIndex]);

  // Client-engine positions for simulatedTime: drives every animation frame.
  const { planets: enginePlanets, moon: engineMoon } = useMemo(() => {
    return calculateTransitingPlanets(simulatedTime, activeReferenceSignIndex);
  }, [simulatedTime, activeReferenceSignIndex]);

  // Snap to the backend's Swiss Ephemeris values once the clock stops moving.
  const { snapshot, status: snapshotStatus } = useTransitSnapshot({
    kundliId,
    timestamp: snapshotTimestamp(simulatedTime),
    houseSystem,
    enabled: !isPlaying,
  });

  const positions = useMemo(
    () =>
      snapshot
        ? applySnapshotToPositions(enginePlanets, snapshot, activeReferenceSignIndex)
        : enginePlanets,
    [snapshot, enginePlanets, activeReferenceSignIndex],
  );

  const currentMoon = useMemo(() => {
    const exactMoon = positions.find((p) => p.name === "Moon");
    return exactMoon ? { ...engineMoon, ...exactMoon } : engineMoon;
  }, [positions, engineMoon]);

  // Both lenses for every graha, recomputed live from the (possibly snapped) positions.
  const analytics = useMemo(
    () => computeTransitAnalytics(positions, natalChart, simulatedTime),
    [positions, natalChart, simulatedTime],
  );

  const moonHouse = houseInLens(analytics.transits.moon, viewMode);
  const isChandrashtama = analytics.transits.moon.houseFromMoon === 8;
  const chandrashtamaHouse = chandrashtamaHouseFor(viewMode, analytics.transits.moon);

  const ephemerisSource = snapshot
    ? { label: "Swiss Ephemeris", tone: "text-emerald-400" }
    : snapshotStatus === "error"
    ? { label: "Approximate · ephemeris unavailable", tone: "text-amber-400" }
    : { label: isPlaying ? "Approximate · live preview" : "Approximate · refining", tone: "text-foreground/60" };

  const renderProps = (compact: boolean): TransitRenderProps => ({
    viewMode,
    baselines,
    planets: positions,
    moon: currentMoon,
    analytics: analytics.transits,
    inspectedHouse: inspectedHouseNumber,
    chandrashtamaHouse,
    onSelectHouse: setSelectedHouse,
    compact,
  });

  const handleLensChange = (lens: TransitLens) => {
    if (lens === viewMode) return;
    setViewMode(lens);
    // A selected house number only means something within one lens.
    setSelectedHouse(null);
  };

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
  const inspectedHouseNumber = selectedHouse ?? moonHouse;
  // The classical Moon-gochar rules are counted from the natal Moon, so in the
  // Lagna lens the inspected house is first mapped to its house from the Moon.
  const inspectedHouseFromMoon =
    viewMode === "moon"
      ? inspectedHouseNumber
      : ((baselines.lagnaSignIndex + inspectedHouseNumber - 1 - baselines.moonSignIndex + 24) % 12) + 1;
  const inspectedHouseRule = MOON_GOCHAR_RULES[inspectedHouseFromMoon] || {
    quality: "neutral" as const,
    title: `House ${inspectedHouseFromMoon}`,
    summary: "Balanced planetary transit.",
    coffeeRecommendation: "Signature House Blend.",
  };

  const renderLensToggle = (testIdPrefix: string, compact = false) => (
    <div
      className={`flex flex-col ${compact ? "gap-2" : "gap-3"} ${
        compact ? "" : "p-4 rounded-2xl border border-primary/40 bg-surface/70 backdrop-blur-xl shadow-lg shadow-primary/10"
      }`}
      data-testid={`${testIdPrefix}-container`}
    >
      <div
        role="radiogroup"
        aria-label="Dual lens"
        className="grid grid-cols-1 sm:grid-cols-2 rounded-2xl border border-border bg-surface-muted/60 p-1.5 gap-1.5"
      >
        {LENS_OPTIONS.map((option) => {
          const selected = viewMode === option.id;
          return (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={selected}
              data-testid={`${testIdPrefix}-${option.id}`}
              onClick={() => handleLensChange(option.id)}
              className={`rounded-xl px-4 ${compact ? "py-2" : "py-3"} text-sm font-semibold transition-all ${
                selected
                  ? "bg-primary text-white shadow-md shadow-primary/30"
                  : "text-foreground/70 hover:text-foreground hover:bg-surface"
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>
      {!compact && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-foreground/70">
          <span data-testid={`${testIdPrefix}-hint`}>
            {LENS_OPTIONS.find((o) => o.id === viewMode)?.hint} (
            {ZODIAC_SYMBOLS[activeReferenceSignIndex]} {ZODIAC_SIGNS[activeReferenceSignIndex]})
          </span>
          <span className={`font-mono font-semibold ${ephemerisSource.tone}`} data-testid="ephemeris-source">
            {ephemerisSource.label}
          </span>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex flex-col gap-6" data-testid="transit-chart">
      {/* Top Banner & Control Ribbon */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-5 rounded-2xl border border-border/70 bg-surface/60 backdrop-blur-xl">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <span className="text-xl">🪐</span>
            <h2 className="font-serif text-2xl font-bold tracking-tight text-foreground">
              Vedic Transit Explorer
            </h2>
            <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded border border-primary/30 bg-primary/10 text-primary">
              Dual Lens · 3 Chart Views
            </span>
          </div>
          <p className="text-xs text-foreground/70 max-w-xl">
            Simulate the nine grahas through time across Circular Wheel, North Indian Diamond and South Indian Grid, seen from your Lagna or your Moon.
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
              <span
                className="font-mono text-xs font-bold text-foreground tabular-nums"
                data-testid="simulated-moment"
              >
                {formatDateTime(simulatedTime)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {renderLensToggle("dual-lens")}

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
              <div className="py-2"><TransitCircularWheel {...renderProps(true)} /></div>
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
              <div className="py-2"><TransitNorthChart {...renderProps(true)} /></div>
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
              <div className="py-2"><TransitSouthChart {...renderProps(true)} /></div>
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
                  {chandrashtamaHouse !== null && (
                    <span className="flex items-center gap-1">
                      <span className="h-2.5 w-2.5 rounded bg-amber-500/30 border border-amber-500" />
                      <span>Chandrashtama</span>
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setIsExpanded(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 py-1 text-xs font-semibold text-foreground/80 hover:text-foreground hover:border-primary/50 transition-all shadow-sm"
                  title="Fullscreen View"
                  aria-label="Expand Transit Chart"
                  data-testid="expand-transit-chart-button"
                >
                  <svg className="w-3.5 h-3.5 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 3.75v4.5m0-4.5h4.5m-4.5 0L9 9M3.75 20.25v-4.5m0 4.5h4.5m-4.5 0L9 15M20.25 3.75h-4.5m4.5 0v4.5m0-4.5L15 9m5.25 11.25h-4.5m4.5 0v-4.5m0 4.5L15 15" />
                  </svg>
                  <span>Expand</span>
                </button>
              </div>
            </div>

            <div className="py-2">
              {chartView === "circular" && <TransitCircularWheel {...renderProps(false)} />}
              {chartView === "north" && <TransitNorthChart {...renderProps(false)} />}
              {chartView === "south" && <TransitSouthChart {...renderProps(false)} />}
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

                {isChandrashtama ? (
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
                  {viewMode === "moon" ? "Natal Moon" : "Ascendant"}
                  {viewMode === "lagna" && ` · ${inspectedHouseFromMoon} from Natal Moon`}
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
              House {moonHouse} from {viewMode === "moon" ? "Moon" : "Lagna"}
            </span>
            {isChandrashtama ? (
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

      <TransitFeed viewMode={viewMode} planets={positions} analytics={analytics} />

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
              Complete schedule of Moon&apos;s ingress into each zodiac sign across the selected date range. Click <strong>&quot;Jump to House&quot;</strong> on any row to align the charts instantly.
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
                            House {houseOfSign(item.signIndex)}
                          </span>
                          {viewMode === "lagna" && (
                            <span className="text-foreground/50"> · {item.houseFromMoon} from Moon</span>
                          )}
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
                    <th className="py-2.5 px-4">H · Lagna</th>
                    <th className="py-2.5 px-4">H · Moon</th>
                    <th className="py-2.5 px-4">BAV</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40 font-mono">
                  {positions.map((planet) => {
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
                        <td className="py-2.5 px-4 tabular-nums text-foreground">
                          {analytics.transits[planetKey(planet.name) as TransitPlanetKey].houseFromLagna}
                        </td>
                        <td className="py-2.5 px-4 tabular-nums text-foreground">
                          {analytics.transits[planetKey(planet.name) as TransitPlanetKey].houseFromMoon}
                        </td>
                        <td className="py-2.5 px-4 tabular-nums text-accent font-bold">
                          {analytics.transits[planetKey(planet.name) as TransitPlanetKey].bavScore ?? "—"}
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
            : "Expanded Transit Simulator"
        }
        subtitle={`Simulated for ${formatDateTime(simulatedTime)} • Speed: ${playSpeed}x • ${viewMode === "lagna" ? "Outer Reality (Lagna)" : "Inner Mindscape (Moon)"}`}
        controls={
          <div className="flex flex-wrap items-center gap-3">
          {renderLensToggle("modal-dual-lens", true)}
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

                {isChandrashtama ? (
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
                  <span className="text-[10px] uppercase font-bold text-foreground/50">House from {viewMode === "moon" ? "Moon" : "Lagna"}</span>
                  <p className="font-bold text-accent text-sm">House {moonHouse}</p>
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
        {chartView === "north" ? (
          <TransitNorthChart {...renderProps(false)} />
        ) : chartView === "south" ? (
          <TransitSouthChart {...renderProps(false)} />
        ) : (
          <TransitCircularWheel {...renderProps(false)} />
        )}
      </ChartExpandModal>
    </div>
  );
}
