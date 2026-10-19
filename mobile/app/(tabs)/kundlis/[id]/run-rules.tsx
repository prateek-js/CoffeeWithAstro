import { FeatureGateNative } from "@/components/feature-flags/FeatureGateNative";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { Button, ScreenBackground } from "@/components/ui";
import { useTheme } from "@/lib/theme";

import { ApiError, evaluateRules } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { setEvaluateResult } from "@/lib/evaluate-store";
import type { EvaluateResults, StoredEvaluateResult } from "@/types/evaluate";

/**
 * Divisional chart (varga) options for the picker — mirrors
 * `frontend/components/rules/RunRulesForm.tsx`'s (Task 16) exact set, which
 * itself mirrors `backend/app/astro/constants.py`'s `VARGA_DIVISORS` (the
 * only divisors `apply_divisional_chart`/`POST /evaluate` actually accept).
 * Deliberately NOT a literal "D1 through D60" sequential range — several
 * divisors in that numeric span (e.g. D5, D6, D8) are not supported by the
 * backend and would produce a validation error.
 */
const DIVISIONAL_CHARTS: { value: string; label: string }[] = [
  { value: "D1", label: "D1 — Rashi" },
  { value: "D2", label: "D2 — Hora" },
  { value: "D3", label: "D3 — Drekkana" },
  { value: "D4", label: "D4 — Chaturthamsa" },
  { value: "D7", label: "D7 — Saptamsa" },
  { value: "D9", label: "D9 — Navamsa" },
  { value: "D10", label: "D10 — Dashamsa" },
  { value: "D12", label: "D12 — Dwadashamsa" },
  { value: "D16", label: "D16 — Shodashamsa" },
  { value: "D20", label: "D20 — Vimshamsa" },
  { value: "D24", label: "D24 — Chaturvimshamsa" },
  { value: "D30", label: "D30 — Trimshamsa" },
  { value: "D40", label: "D40 — Khavedamsa" },
  { value: "D45", label: "D45 — Akshavedamsa" },
  { value: "D60", label: "D60 — Shashtiamsa" },
];

/**
 * Run-rules screen (Task 23): divisional-chart picker (default D1) + a Run
 * button. RN has no native `<select>`, so the picker is a wrapped grid of
 * selectable chips — the same pattern `chart.tsx`'s house-system selector
 * (Task 22) already established for an analogous small-option-set choice.
 *
 * Calls the Next.js proxy `POST /api/evaluate` (via `evaluateRules`, not
 * FastAPI directly — see that function's doc comment in `mobile/lib/api.ts`
 * for why), and on success stashes the result via
 * `mobile/lib/evaluate-store.ts` before navigating to the results screen —
 * the RN analogue of `RunRulesForm.tsx`'s `sessionStorage` bridge (Task 16).
 */
function RunRulesScreenContent() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { token } = useAuth();
  const router = useRouter();
  const { theme } = useTheme();
  const c = theme.colors;

  const [divisionalChart, setDivisionalChart] = useState("D1");
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRun = async () => {
    if (!token || !id) return;
    setError(null);
    setIsRunning(true);
    try {
      const results: EvaluateResults = await evaluateRules(token, id, divisionalChart);
      const stored: StoredEvaluateResult = {
        kundliId: id,
        divisionalChart,
        generatedAt: new Date().toISOString(),
        results,
      };
      setEvaluateResult(id, stored);
      router.push(`/(tabs)/kundlis/${id}/results`);
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 403
          ? "You do not have access to this kundli."
          : err instanceof ApiError && err.status === 404
            ? "Kundli not found."
            : "Failed to run rules. Please try again.",
      );
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <ScreenBackground>
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={[styles.label, { color: c.foreground }]}>Divisional chart</Text>
      <View style={styles.chartGrid}>
        {DIVISIONAL_CHARTS.map((chart) => (
          <TouchableOpacity
            key={chart.value}
            onPress={() => setDivisionalChart(chart.value)}
            style={[
              styles.chartOption,
              { borderColor: c.border, backgroundColor: c.surface, borderRadius: theme.radii.sm },
              divisionalChart === chart.value && { backgroundColor: c.primary, borderColor: c.primary },
            ]}
            testID={`divisional-chart-${chart.value}`}
          >
            <Text
              style={[
                styles.chartOptionText,
                { color: divisionalChart === chart.value ? c.primaryForeground : c.foreground },
              ]}
            >
              {chart.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {error && <Text style={[styles.error, { color: c.danger }]}>{error}</Text>}

      <Button
        style={styles.runButton}
        textStyle={styles.runButtonText}
        onPress={handleRun}
        isLoading={isRunning}
        testID="run-rules-button"
      >
        {isRunning ? "Running…" : "Run rules"}
      </Button>

      <Button
        variant="outline"
        onPress={() => router.push("/(tabs)/kundlis/rules")}
        testID="browse-rules-button"
      >
        Browse rules
      </Button>
    </ScrollView>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 16 },
  label: { fontSize: 13, fontWeight: "600" },
  chartGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chartOption: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderWidth: 1,
  },
  chartOptionText: { fontSize: 12, fontWeight: "600" },
  error: { fontSize: 13 },
  runButton: { paddingVertical: 12 },
  runButtonText: { fontWeight: "600", fontSize: 15 },
});

export default function RunRulesScreen() {
  return (
    <FeatureGateNative feature="rule_engine" title="The rules engine" whenHidden="notice">
      <RunRulesScreenContent />
    </FeatureGateNative>
  );
}
