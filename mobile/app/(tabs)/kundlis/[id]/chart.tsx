import { useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import { fetchChart } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useTheme } from "@/lib/theme";
import { DashaListNative } from "@/components/chart/DashaListNative";
import { KPTableNative } from "@/components/chart/KPTableNative";
import { NorthIndianChartNative } from "@/components/chart/NorthIndianChartNative";
import { SouthIndianChartNative } from "@/components/chart/SouthIndianChartNative";
import type {
  ChartData,
  HouseSystem,
} from "@/types/chart";
import {
  DIVISIONAL_CHART_NAMES,
  divisionalChartPlanets,
} from "@/types/chart";

type ChartView = "north" | "south" | "divisional" | "dasha" | "kp";

const CHART_VIEWS: { id: ChartView; label: string }[] = [
  { id: "north", label: "North" },
  { id: "south", label: "South" },
  { id: "divisional", label: "Var" },
  { id: "dasha", label: "Dasha" },
  { id: "kp", label: "KP" },
];

/**
 * Birth chart viewer (Task 22; reskinned in Task 39 — the view tabs and
 * house-system selector now use the theme's `primary`/`surface`/`border`
 * roles, matching the web reskin's ChartTabs presentation). North/South
 * Indian chart toggle (SVG via `react-native-svg`), Dasha list, and KP
 * sublord table, all within a single `ScrollView` — matching
 * `frontend/components/chart/ChartTabs.tsx`'s pattern of switching *views*
 * being a purely local, non-fetching action; only the house-system selector
 * below re-fetches.
 *
 * Calls FastAPI directly via `fetchChart` (`mobile/lib/api.ts`) — FastAPI
 * enforces kundli ownership on its chart endpoints (404-before-403 on both
 * GET and POST), so this direct call is subject to the same ownership
 * enforcement as the web app's proxy route.
 */
export default function ChartScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { token } = useAuth();
  const { theme } = useTheme();

  const c = theme.colors;

  const [houseSystem, setHouseSystem] = useState<HouseSystem>("P");
  const [chart, setChart] = useState<ChartData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeView, setActiveView] = useState<ChartView>("north");
  const [divisionalChart, setDivisionalChart] = useState("D9");

  const styles = getStyles(c);

  const load = useCallback(async () => {
    if (!token || !id) return;
    setError(null);
    try {
      setChart(await fetchChart(token, id, houseSystem));
    } catch {
      setError("Failed to load chart. Please try again.");
    }
  }, [token, id, houseSystem]);

  useEffect(() => {
    // Wrapped in an inner async IIFE (rather than calling `load()` directly)
    // so `setLoading` isn't invoked synchronously from within the effect
    // body via a function reference — matches the pattern used in
    // `kundlis/index.tsx` and satisfies `react-hooks/set-state-in-effect`.
    (async () => {
      setLoading(true);
      await load();
      setLoading(false);
    })();
  }, [load]);

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      style={{ backgroundColor: c.background }}
    >
      <View style={styles.tabRow}>
        {CHART_VIEWS.map((view) => (
          <TouchableOpacity
            key={view.id}
            onPress={() => setActiveView(view.id)}
            style={[styles.tab, activeView === view.id && styles.tabActive]}
            testID={`chart-tab-${view.id}`}
          >
            <Text style={[styles.tabText, activeView === view.id && styles.tabTextActive]}>
              {view.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.houseSystemRow}>
        <Text style={styles.houseSystemLabel}>House system:</Text>
        {(["P", "W"] as HouseSystem[]).map((system) => (
          <TouchableOpacity
            key={system}
            onPress={() => setHouseSystem(system)}
            style={[
              styles.houseSystemButton,
              houseSystem === system && styles.houseSystemButtonActive,
            ]}
            testID={`house-system-${system}`}
          >
            <Text
              style={[
                styles.houseSystemButtonText,
                houseSystem === system && styles.houseSystemButtonTextActive,
              ]}
            >
              {system === "P" ? "Placidus" : "Whole Sign"}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading && <ActivityIndicator style={styles.spinner} color={c.primary} />}
      {error && <Text style={styles.error}>{error}</Text>}

      {chart && !loading && !error && (
        <View style={styles.content}>
          {(activeView === "north" || activeView === "south") && (
            <View style={styles.chartBox}>
              {activeView === "north" ? (
                <NorthIndianChartNative planets={chart.planets} />
              ) : (
                <SouthIndianChartNative planets={chart.planets} />
              )}
            </View>
          )}
          {activeView === "divisional" && (
            <View style={styles.content}>
              <View style={styles.varRow}>
                {DIVISIONAL_CHART_NAMES.map(({ id, label }) => (
                  <TouchableOpacity
                    key={id}
                    onPress={() => setDivisionalChart(id)}
                    style={[
                      styles.varButton,
                      divisionalChart === id && styles.varButtonActive,
                    ]}
                    testID={`divisional-tab-${id}`}
                  >
                    <Text
                      style={[
                        styles.varButtonText,
                        divisionalChart === id && styles.varButtonTextActive,
                      ]}
                      numberOfLines={1}
                    >
                      {label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              {(() => {
                const vargaPlanets = divisionalChartPlanets(
                  chart.divisional_charts[divisionalChart],
                );
                if (!vargaPlanets) {
                  return (
                    <Text style={styles.varEmpty}>
                      Divisional chart {divisionalChart} is not available.
                    </Text>
                  );
                }
                return (
                  <View style={styles.chartBox}>
                    <NorthIndianChartNative planets={vargaPlanets} />
                  </View>
                );
              })()}
            </View>
          )}
          {activeView === "dasha" && <DashaListNative dashas={chart.dashas} />}
          {activeView === "kp" && <KPTableNative cusps={chart.kp_cusps} />}
        </View>
      )}
    </ScrollView>
  );
}

const getStyles = (c: ReturnType<typeof useTheme>["theme"]["colors"]) =>
  StyleSheet.create({
    container: { padding: 16, gap: 16 },
    tabRow: { flexDirection: "row", gap: 8 },
    tab: {
      paddingVertical: 8,
      paddingHorizontal: 12,
      borderRadius: 6,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
      backgroundColor: c.surface,
    },
    tabActive: { backgroundColor: c.primary, borderColor: c.primary },
    tabText: { fontSize: 13, fontWeight: "600", color: c.foreground },
    tabTextActive: { color: c.primaryForeground },
    houseSystemRow: { flexDirection: "row", alignItems: "center", gap: 8 },
    houseSystemLabel: { fontSize: 13, color: c.foreground },
    houseSystemButton: {
      paddingVertical: 6,
      paddingHorizontal: 10,
      borderRadius: 6,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
      backgroundColor: c.surface,
    },
    houseSystemButtonActive: { backgroundColor: c.accent, borderColor: c.accent },
    houseSystemButtonText: { fontSize: 12, color: c.foreground },
    houseSystemButtonTextActive: { color: c.primaryForeground },
    spinner: { marginTop: 24 },
    error: { color: c.danger },
    content: { gap: 20 },
    chartBox: { width: "100%", aspectRatio: 1, maxWidth: 420, alignSelf: "center" },
    varRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 6,
      justifyContent: "center",
    },
    varButton: {
      paddingVertical: 5,
      paddingHorizontal: 8,
      borderRadius: 6,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
      backgroundColor: c.surface,
    },
    varButtonActive: { backgroundColor: c.primary, borderColor: c.primary },
    varButtonText: { fontSize: 11, fontWeight: "600", color: c.foreground },
    varButtonTextActive: { color: c.primaryForeground },
    varEmpty: { textAlign: "center", color: c.foreground, opacity: 0.7 },
  });
