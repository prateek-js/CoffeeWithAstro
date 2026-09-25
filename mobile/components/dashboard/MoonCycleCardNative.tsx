import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Platform, ScrollView, StyleSheet, Text, View } from "react-native";

import { getMoonCycle, type MoonCycleData, type UpcomingMoonPhase } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useTheme } from "@/lib/theme";

import { MoonGraphicNative } from "./MoonGraphicNative";

/**
 * Native port of `frontend/components/dashboard/MoonCycleCard.tsx`. Fetches
 * `GET /daily-brew/moon-cycle` directly (global, kundli-independent) via
 * `getMoonCycle`. Mobile deviation from web (per TASK-027): the "Upcoming
 * Phases" section is a horizontal-scroll 4-tile strip instead of web's
 * 2/4-column grid.
 */

const WAXING_PHASES = new Set([
  "New Moon",
  "Waxing Crescent",
  "First Quarter",
  "Waxing Gibbous",
]);

function isWaxingPhase(phaseName: string): boolean {
  return WAXING_PHASES.has(phaseName);
}

function tileIlluminationPercent(phaseName: string): number {
  if (phaseName === "New Moon") return 0;
  if (phaseName === "Full Moon") return 100;
  return 50;
}

function daysUntil(isoTimestamp: string, now: Date): number {
  const target = new Date(isoTimestamp).getTime();
  const diffMs = target - now.getTime();
  return Math.max(0, Math.ceil(diffMs / (24 * 60 * 60 * 1000)));
}

function countdownText(days: number): string {
  if (days === 0) return "Today";
  if (days === 1) return "In 1 day";
  return `In ${days} days`;
}

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function UpcomingTile({ phase, c }: { phase: UpcomingMoonPhase; c: ReturnType<typeof useTheme>["theme"]["colors"] }) {
  const styles = useMemo(() => getStyles(c), [c]);
  const days = daysUntil(phase.exact_timestamp, new Date());

  return (
    <View style={[styles.tile, { backgroundColor: c.surfaceMuted, borderColor: c.border }]}>
      <MoonGraphicNative
        size="sm"
        illuminationPercent={tileIlluminationPercent(phase.phase_name)}
        waxing={isWaxingPhase(phase.phase_name)}
      />
      <Text style={[styles.tilePhase, { color: c.foreground }]}>{phase.phase_name}</Text>
      <Text style={[styles.tileMeta, { color: c.foreground, opacity: 0.6 }]}>
        {formatDate(phase.exact_timestamp)} · {phase.sign}
      </Text>
      <Text style={[styles.tileCountdown, { color: c.primary }]}>{countdownText(days)}</Text>
      <Text style={[styles.tileRitual, { color: c.foreground, opacity: 0.45 }]}>{phase.ritual_note}</Text>
    </View>
  );
}

export function MoonCycleCardNative() {
  const { token } = useAuth();
  const { theme } = useTheme();
  const c = theme.colors;
  const styles = useMemo(() => getStyles(c), [c]);

  const [data, setData] = useState<MoonCycleData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const result = await getMoonCycle(token);
        if (!cancelled) setData(result);
      } catch {
        if (!cancelled) setError("Failed to load the moon cycle.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  if (loading) {
    return (
      <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]} testID="moon-cycle-card">
        <ActivityIndicator color={c.primary} />
      </View>
    );
  }

  if (error || !data) {
    return (
      <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]} testID="moon-cycle-card">
        <Text style={[styles.error, { color: c.danger }]}>{error ?? "Moon cycle unavailable."}</Text>
      </View>
    );
  }

  const { current_phase: phase, upcoming_phases: upcoming } = data;

  return (
    <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]} testID="moon-cycle-card">
      <Text style={[styles.tag, { color: c.foreground }]}>MOON CYCLE</Text>
      <Text style={[styles.title, { color: c.foreground }]}>{phase.phase_name}</Text>

      <View style={styles.heroRow}>
        <MoonGraphicNative size="lg" illuminationPercent={phase.illumination_percent} waxing={isWaxingPhase(phase.phase_name)} />
        <View style={styles.heroDetails}>
          <View style={[styles.pill, { backgroundColor: c.surfaceMuted, borderColor: c.border }]}>
            <Text style={[styles.pillText, { color: c.accent }]}>{Math.round(phase.illumination_percent)}% illuminated</Text>
          </View>
          <Text style={[styles.detailLine, { color: c.foreground, opacity: 0.7 }]}>
            Day {Math.round(phase.age_days)} · {phase.paksha}
          </Text>
          <Text style={[styles.detailLine, { color: c.foreground, opacity: 0.7 }]}>
            {phase.sign} · {phase.nakshatra} (pada {phase.nakshatra_pada})
          </Text>
        </View>
      </View>

      <Text style={[styles.sectionLabel, { color: c.foreground, opacity: 0.6 }]}>Upcoming Phases</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tileRow}>
        {upcoming.map((upcomingPhase, i) => (
          <UpcomingTile key={`${upcomingPhase.phase_name}-${i}`} phase={upcomingPhase} c={c} />
        ))}
      </ScrollView>
    </View>
  );
}

const getStyles = (c: ReturnType<typeof useTheme>["theme"]["colors"]) =>
  StyleSheet.create({
    card: {
      borderRadius: 12,
      borderWidth: 1,
      padding: 16,
      gap: 12,
    },
    tag: {
      fontSize: 10,
      fontWeight: "600",
      letterSpacing: 1,
      opacity: 0.6,
    },
    title: {
      fontSize: 18,
      fontWeight: "bold",
      marginTop: -4,
      fontFamily: Platform.OS === "ios" ? "Georgia" : "serif",
    },
    heroRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 16,
    },
    heroDetails: {
      flex: 1,
      gap: 6,
    },
    pill: {
      alignSelf: "flex-start",
      borderRadius: 999,
      borderWidth: 1,
      paddingHorizontal: 10,
      paddingVertical: 4,
    },
    pillText: {
      fontSize: 11,
      fontWeight: "600",
    },
    detailLine: {
      fontSize: 12,
    },
    sectionLabel: {
      fontSize: 11,
      fontWeight: "600",
      letterSpacing: 0.5,
      marginTop: 4,
    },
    tileRow: {
      gap: 10,
      paddingRight: 4,
    },
    tile: {
      width: 140,
      borderRadius: 10,
      borderWidth: 1,
      padding: 10,
      alignItems: "center",
      gap: 4,
    },
    tilePhase: {
      fontSize: 12,
      fontWeight: "600",
      textAlign: "center",
    },
    tileMeta: {
      fontSize: 10,
      textAlign: "center",
    },
    tileCountdown: {
      fontSize: 11,
      fontWeight: "600",
    },
    tileRitual: {
      fontSize: 9,
      textAlign: "center",
      lineHeight: 12,
    },
    error: {
      fontSize: 13,
      textAlign: "center",
    },
  });
