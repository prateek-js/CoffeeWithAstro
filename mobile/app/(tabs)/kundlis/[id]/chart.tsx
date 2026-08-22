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
import { DashaListNative } from "@/components/chart/DashaListNative";
import { KPTableNative } from "@/components/chart/KPTableNative";
import { NorthIndianChartNative } from "@/components/chart/NorthIndianChartNative";
import { SouthIndianChartNative } from "@/components/chart/SouthIndianChartNative";
import type { ChartData, HouseSystem } from "@/types/chart";

type ChartView = "north" | "south" | "dasha" | "kp";

const CHART_VIEWS: { id: ChartView; label: string }[] = [
  { id: "north", label: "North" },
  { id: "south", label: "South" },
  { id: "dasha", label: "Dasha" },
  { id: "kp", label: "KP" },
];

/**
 * Birth chart viewer (Task 22): North/South Indian chart toggle (SVG via
 * `react-native-svg`), Dasha list, and KP sublord table, all within a
 * single `ScrollView` — matching `frontend/components/chart/ChartTabs.tsx`'s
 * pattern of switching *views* being a purely local, non-fetching action;
 * only the house-system selector below re-fetches.
 *
 * Calls FastAPI directly via `fetchChart` (`mobile/lib/api.ts`) — see that
 * file's top-level doc comment for the known kundli-ownership-check gap
 * this inherits (FastAPI's `/chart/{id}` does not verify the caller owns
 * the kundli; only the web app's `/api/chart/[id]` proxy route does).
 */
export default function ChartScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { token } = useAuth();

  const [houseSystem, setHouseSystem] = useState<HouseSystem>("P");
  const [chart, setChart] = useState<ChartData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeView, setActiveView] = useState<ChartView>("north");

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
    <ScrollView contentContainerStyle={styles.container}>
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
            style={[styles.houseSystemButton, houseSystem === system && styles.houseSystemButtonActive]}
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

      {loading && <ActivityIndicator style={styles.spinner} />}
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
          {activeView === "dasha" && <DashaListNative dashas={chart.dashas} />}
          {activeView === "kp" && <KPTableNative cusps={chart.kp_cusps} />}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 16 },
  tabRow: { flexDirection: "row", gap: 8 },
  tab: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.15)",
  },
  tabActive: { backgroundColor: "#208AEF", borderColor: "#208AEF" },
  tabText: { fontSize: 13, fontWeight: "600" },
  tabTextActive: { color: "#fff" },
  houseSystemRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  houseSystemLabel: { fontSize: 13 },
  houseSystemButton: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.15)",
  },
  houseSystemButtonActive: { backgroundColor: "#111", borderColor: "#111" },
  houseSystemButtonText: { fontSize: 12 },
  houseSystemButtonTextActive: { color: "#fff" },
  spinner: { marginTop: 24 },
  error: { color: "#dc2626" },
  content: { gap: 20 },
  chartBox: { width: "100%", aspectRatio: 1, maxWidth: 420, alignSelf: "center" },
});
