import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState, StyleSheet, Text, TouchableOpacity, View } from "react-native";

import {
  calculateMoonIngressSchedule,
  calculateTransitingPlanets,
  MOON_GOCHAR_RULES,
  ZODIAC_SIGNS,
  ZODIAC_SYMBOLS,
  type HouseIngressEvent,
} from "@/lib/moon-transit-engine";
import { useTheme } from "@/lib/theme";
import {
  computeTransitAnalytics,
  extractNatalBaselines,
  type TransitLens,
} from "@/lib/transit-lenses";
import { applySnapshotToPositions, snapshotTimestamp } from "@/lib/transit-snapshot";
import { useTransitSnapshot } from "@/lib/use-transit-snapshot";
import type { ChartData, HouseSystem } from "@/types/chart";

import { TransitCircularWheelNative } from "./transit/TransitCircularWheelNative";
import { TransitFeedNative } from "./transit/TransitFeedNative";
import { TransitNorthChartNative } from "./transit/TransitNorthChartNative";
import { TransitScrubberNative } from "./transit/TransitScrubberNative";
import { TransitSouthChartNative } from "./transit/TransitSouthChartNative";
import {
  anchorSignIndex,
  chandrashtamaHouseFor,
  houseInLens,
  type TransitRenderProps,
} from "./transit/geometry";

export interface TransitChartNativeProps {
  natalChart: ChartData | null;
  kundliId: string;
  houseSystem?: HouseSystem;
}

type ChartStyle = "circular" | "north" | "south";

const LENS_OPTIONS: { id: TransitLens; label: string; hint: string }[] = [
  { id: "lagna", label: "Outer Reality (Lagna)", hint: "Physical, external effects: House 1 is your Ascendant sign" },
  { id: "moon", label: "Inner Mindscape (Moon)", hint: "Emotional, internal effects: House 1 is your natal Moon sign" },
];

const STYLE_OPTIONS: { id: ChartStyle; label: string }[] = [
  { id: "circular", label: "Circular" },
  { id: "north", label: "North" },
  { id: "south", label: "South" },
];

const PRESET_RANGES = [
  { label: "7d", days: 7 },
  { label: "14d", days: 14 },
  { label: "28d", days: 28 },
  { label: "60d", days: 60 },
  { label: "90d", days: 90 },
];

const SPEED_OPTIONS = [0.5, 1, 2, 5, 10, 25];

// 1 real second = 6 simulated hours * speed. State is committed at most every
// FRAME_INTERVAL_MS so the SVG charts are not re-rendered at 60fps on a phone.
const SIM_MS_PER_REAL_MS = 21600;
const FRAME_INTERVAL_MS = 66;

function formatDateTime(date: Date): string {
  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

/**
 * Mobile port of the web Transit tab (`frontend/components/chart/TransitChart.tsx`):
 * the nine grahas simulated through time on a Circular / North / South chart,
 * read through either the Lagna or the Moon lens, with Ashtakavarga, Vedha,
 * Dasha-lord emphasis and per-lens interpretation. The client engine drives
 * playback; once the clock stops, the backend's Swiss Ephemeris snapshot
 * overrides longitude/sign/retrograde.
 *
 * All simulation state (time, play, speed, range) lives here, above the lens
 * and chart-style controls, so switching either never moves the clock.
 */
export function TransitChartNative({ natalChart, kundliId, houseSystem = "P" }: TransitChartNativeProps) {
  const { theme } = useTheme();
  const c = theme.colors;

  const baselines = useMemo(() => extractNatalBaselines(natalChart), [natalChart]);

  const [viewMode, setViewMode] = useState<TransitLens>("moon");
  const [chartStyle, setChartStyle] = useState<ChartStyle>("north");
  const [selectedHouse, setSelectedHouse] = useState<number | null>(null);

  const [startDate] = useState(() => new Date());
  const [rangeDays, setRangeDays] = useState(28);
  const [simulatedTime, setSimulatedTime] = useState(() => new Date());
  const [isPlaying, setIsPlaying] = useState(false);
  const [playSpeed, setPlaySpeed] = useState(1);

  const endDate = useMemo(
    () => new Date(startDate.getTime() + rangeDays * 24 * 3600 * 1000),
    [startDate, rangeDays],
  );

  const activeReferenceSignIndex = anchorSignIndex(viewMode, baselines);

  const ingressSchedule = useMemo(
    () => calculateMoonIngressSchedule(startDate, endDate, activeReferenceSignIndex),
    [startDate, endDate, activeReferenceSignIndex],
  );

  const { planets: enginePlanets, moon: engineMoon } = useMemo(
    () => calculateTransitingPlanets(simulatedTime, activeReferenceSignIndex),
    [simulatedTime, activeReferenceSignIndex],
  );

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

  const analytics = useMemo(
    () => computeTransitAnalytics(positions, natalChart, simulatedTime),
    [positions, natalChart, simulatedTime],
  );

  const moonHouse = houseInLens(analytics.transits.moon, viewMode);
  const inspectedHouse = selectedHouse ?? moonHouse;
  // The classical Moon-gochar rules are counted from the natal Moon, so in the
  // Lagna lens the inspected house is first mapped to its house from the Moon.
  const inspectedHouseFromMoon =
    viewMode === "moon"
      ? inspectedHouse
      : ((baselines.lagnaSignIndex + inspectedHouse - 1 - baselines.moonSignIndex + 24) % 12) + 1;
  const inspectedRule = MOON_GOCHAR_RULES[inspectedHouseFromMoon] ?? {
    quality: "neutral" as const,
    title: `House ${inspectedHouseFromMoon}`,
    summary: "Balanced planetary transit.",
    coffeeRecommendation: "Signature House Blend.",
  };

  const ephemerisLabel = snapshot
    ? "Swiss Ephemeris"
    : snapshotStatus === "error"
    ? "Approximate · ephemeris unavailable"
    : isPlaying
    ? "Approximate · live preview"
    : "Approximate · refining";

  const handleLensChange = (lens: TransitLens) => {
    if (lens === viewMode) return;
    setViewMode(lens);
    setSelectedHouse(null);
  };

  // Playback loop. Cleaned up on pause, speed/range change and unmount.
  const frameRef = useRef<number | null>(null);
  useEffect(() => {
    if (!isPlaying) return;

    let last = Date.now();
    let pending = 0;
    const loop = () => {
      const now = Date.now();
      pending += now - last;
      last = now;
      if (pending >= FRAME_INTERVAL_MS) {
        const simulatedDeltaMs = pending * SIM_MS_PER_REAL_MS * playSpeed;
        pending = 0;
        setSimulatedTime((prev) => {
          const next = prev.getTime() + simulatedDeltaMs;
          return next >= endDate.getTime() ? new Date(startDate.getTime()) : new Date(next);
        });
      }
      frameRef.current = requestAnimationFrame(loop);
    };
    frameRef.current = requestAnimationFrame(loop);

    return () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    };
  }, [isPlaying, playSpeed, startDate, endDate]);

  // A backgrounded app must not keep animating.
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") setIsPlaying(false);
    });
    return () => subscription.remove();
  }, []);

  const progressPct = useMemo(() => {
    const total = endDate.getTime() - startDate.getTime();
    if (total <= 0) return 0;
    return Math.max(0, Math.min(100, ((simulatedTime.getTime() - startDate.getTime()) / total) * 100));
  }, [simulatedTime, startDate, endDate]);

  const handleScrub = useCallback(
    (pct: number) => {
      const total = endDate.getTime() - startDate.getTime();
      setSimulatedTime(new Date(startDate.getTime() + (pct / 100) * total));
    },
    [startDate, endDate],
  );

  const stepTime = (hours: number) => {
    setSimulatedTime((prev) => new Date(prev.getTime() + hours * 3600 * 1000));
  };

  const jumpToIngress = (event: HouseIngressEvent) => {
    setSimulatedTime(new Date(event.ingressTime.getTime() + 1000 * 60 * 5));
    setSelectedHouse(event.houseFromMoon);
  };

  const stepSign = (direction: 1 | -1) => {
    const currentMs = simulatedTime.getTime();
    if (direction === 1) {
      const next = ingressSchedule.find((e) => e.ingressTime.getTime() > currentMs + 60000);
      if (next) jumpToIngress(next);
      else stepTime(54);
    } else {
      const past = ingressSchedule.filter((e) => e.ingressTime.getTime() < currentMs - 60000);
      if (past.length > 0) jumpToIngress(past[past.length - 1]);
      else stepTime(-54);
    }
  };

  const resetToNow = () => {
    setIsPlaying(false);
    setSimulatedTime(new Date());
  };

  const renderProps: TransitRenderProps = {
    viewMode,
    baselines,
    planets: positions,
    moon: currentMoon,
    analytics: analytics.transits,
    inspectedHouse,
    chandrashtamaHouse: chandrashtamaHouseFor(viewMode, analytics.transits.moon),
    onSelectHouse: setSelectedHouse,
  };

  const chip = (selected: boolean) => [
    styles.chip,
    { borderColor: selected ? c.primary : c.border, backgroundColor: selected ? c.primary : "transparent" },
  ];
  const chipText = (selected: boolean) => [
    styles.chipText,
    { color: selected ? c.primaryForeground : c.foreground },
  ];

  return (
    <View style={styles.root} testID="transit-chart">
      <View style={[styles.card, { borderColor: c.border, backgroundColor: c.surface }]}>
        <Text style={[styles.title, { color: c.foreground }]}>🪐 Vedic Transit Explorer</Text>
        <Text style={[styles.note, { color: c.foreground }]}>
          Simulate the nine grahas through time, seen from your Lagna or your Moon.
        </Text>

        <View accessibilityRole="radiogroup" accessibilityLabel="Dual lens" style={styles.lensRow}>
          {LENS_OPTIONS.map((option) => {
            const selected = viewMode === option.id;
            return (
              <TouchableOpacity
                key={option.id}
                onPress={() => handleLensChange(option.id)}
                accessibilityRole="radio"
                accessibilityState={{ selected, checked: selected }}
                style={[
                  styles.lensButton,
                  { borderColor: selected ? c.primary : c.border, backgroundColor: selected ? c.primary : c.surfaceMuted },
                ]}
                testID={`transit-lens-${option.id}`}
              >
                <Text style={[styles.lensText, { color: selected ? c.primaryForeground : c.foreground }]}>
                  {option.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <Text style={[styles.note, { color: c.foreground }]} testID="transit-lens-hint">
          {`${LENS_OPTIONS.find((o) => o.id === viewMode)?.hint} (${ZODIAC_SYMBOLS[activeReferenceSignIndex]} ${ZODIAC_SIGNS[activeReferenceSignIndex]})`}
        </Text>
        <Text
          style={[styles.source, { color: snapshot ? c.success : c.foreground }]}
          testID="ephemeris-source"
        >
          {ephemerisLabel}
        </Text>
      </View>

      <View style={styles.chipRow}>
        {STYLE_OPTIONS.map((option) => (
          <TouchableOpacity
            key={option.id}
            onPress={() => setChartStyle(option.id)}
            style={chip(chartStyle === option.id)}
            accessibilityRole="button"
            accessibilityState={{ selected: chartStyle === option.id }}
            testID={`transit-style-${option.id}`}
          >
            <Text style={chipText(chartStyle === option.id)}>{option.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.chartBox}>
        {chartStyle === "circular" && <TransitCircularWheelNative {...renderProps} colors={c} />}
        {chartStyle === "north" && <TransitNorthChartNative {...renderProps} colors={c} />}
        {chartStyle === "south" && <TransitSouthChartNative {...renderProps} colors={c} />}
      </View>

      <View style={[styles.card, { borderColor: c.border, backgroundColor: c.surface }]}>
        <Text style={[styles.time, { color: c.foreground }]} testID="transit-sim-time">
          {formatDateTime(simulatedTime)}
        </Text>

        <TransitScrubberNative value={progressPct} onChange={handleScrub} label="Timeline position" />
        <View style={styles.rangeLabels}>
          <Text style={[styles.note, { color: c.foreground }]}>{formatDateTime(startDate)}</Text>
          <Text style={[styles.note, { color: c.foreground }]}>{formatDateTime(endDate)}</Text>
        </View>

        <View style={styles.transportRow}>
          <TouchableOpacity
            onPress={() => setIsPlaying((p) => !p)}
            style={[styles.playButton, { backgroundColor: isPlaying ? c.warning : c.primary }]}
            accessibilityRole="button"
            testID="transit-play"
          >
            <Text style={[styles.playText, { color: c.primaryForeground }]}>
              {isPlaying ? "⏸ Pause" : "▶ Play"}
            </Text>
          </TouchableOpacity>
          {([
            ["transit-prev-sign", "◄ Sign", () => stepSign(-1)],
            ["transit-minus-hour", "-1h", () => stepTime(-1)],
            ["transit-plus-hour", "+1h", () => stepTime(1)],
            ["transit-next-sign", "Sign ►", () => stepSign(1)],
          ] as const).map(([id, label, onPress]) => (
            <TouchableOpacity
              key={id}
              onPress={onPress}
              style={[styles.stepButton, { borderColor: c.border }]}
              accessibilityRole="button"
              testID={id}
            >
              <Text style={[styles.chipText, { color: c.foreground }]}>{label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.chipRow}>
          <Text style={[styles.label, { color: c.foreground }]}>Range</Text>
          {PRESET_RANGES.map((preset) => (
            <TouchableOpacity
              key={preset.days}
              onPress={() => setRangeDays(preset.days)}
              style={chip(rangeDays === preset.days)}
              accessibilityRole="button"
              accessibilityState={{ selected: rangeDays === preset.days }}
              testID={`transit-range-${preset.days}`}
            >
              <Text style={chipText(rangeDays === preset.days)}>{preset.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <View style={styles.chipRow}>
          <Text style={[styles.label, { color: c.foreground }]}>Speed</Text>
          {SPEED_OPTIONS.map((speed) => (
            <TouchableOpacity
              key={speed}
              onPress={() => setPlaySpeed(speed)}
              style={chip(playSpeed === speed)}
              accessibilityRole="button"
              accessibilityState={{ selected: playSpeed === speed }}
              testID={`transit-speed-${speed}`}
            >
              <Text style={chipText(playSpeed === speed)}>{`${speed}x`}</Text>
            </TouchableOpacity>
          ))}
          <TouchableOpacity
            onPress={resetToNow}
            style={[styles.chip, { borderColor: c.accent }]}
            accessibilityRole="button"
            testID="transit-reset-now"
          >
            <Text style={[styles.chipText, { color: c.accent }]}>✦ Now</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={[styles.card, { borderColor: c.border, backgroundColor: c.surface }]} testID="transit-moon-card">
        <Text style={[styles.tag, { color: c.accent }]}>CHANDRA NOW</Text>
        <Text style={[styles.title, { color: c.foreground }]}>
          {`${ZODIAC_SYMBOLS[currentMoon.signIndex]} ${currentMoon.signName} · ${currentMoon.degreeFormatted}`}
        </Text>
        <Text style={[styles.note, { color: c.foreground }]}>
          {`${currentMoon.nakshatraName} (pada ${currentMoon.pada}) · ${currentMoon.phaseName}, ${currentMoon.paksha} ${currentMoon.tithiName}`}
        </Text>
        <Text style={[styles.note, { color: c.foreground }]}>
          {`House ${moonHouse} from ${viewMode === "lagna" ? "Lagna" : "Moon"}${
            analytics.transits.moon.houseFromMoon === 8 ? " · Chandrashtama" : ""
          } · ~${currentMoon.remainingHoursInSign}h left in sign`}
        </Text>
      </View>

      <View style={[styles.card, { borderColor: c.border, backgroundColor: c.surface }]} testID="transit-house-inspector">
        <Text style={[styles.tag, { color: c.accent }]}>{`HOUSE ${inspectedHouse} INSPECTOR${viewMode === "lagna" ? ` · ${inspectedHouseFromMoon} FROM MOON` : ""}`}</Text>
        <Text style={[styles.title, { color: c.foreground }]}>{inspectedRule.title}</Text>
        <Text style={[styles.note, { color: c.foreground }]}>{inspectedRule.summary}</Text>
      </View>

      <TransitFeedNative viewMode={viewMode} planets={positions} analytics={analytics} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 14 },
  card: { borderWidth: 1, borderRadius: 14, padding: 14, gap: 10 },
  title: { fontSize: 17, fontWeight: "700" },
  tag: { fontSize: 11, fontWeight: "700", letterSpacing: 0.8 },
  note: { fontSize: 12, opacity: 0.7 },
  source: { fontSize: 12, fontWeight: "700" },
  time: { fontSize: 16, fontWeight: "700" },
  label: { fontSize: 12, fontWeight: "600", opacity: 0.7 },
  lensRow: { gap: 8 },
  lensButton: { borderWidth: 1, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 14, alignItems: "center" },
  lensText: { fontSize: 14, fontWeight: "700" },
  chipRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  chipText: { fontSize: 12, fontWeight: "600" },
  chartBox: { width: "100%", aspectRatio: 1 },
  rangeLabels: { flexDirection: "row", justifyContent: "space-between" },
  transportRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
  playButton: { borderRadius: 12, paddingHorizontal: 16, paddingVertical: 10 },
  playText: { fontSize: 13, fontWeight: "700" },
  stepButton: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8 },
});
