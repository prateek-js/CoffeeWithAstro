import { FeatureGateNative } from "@/components/feature-flags/FeatureGateNative";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { ResultCard } from "@/components/rules/ResultCard";
import { Button, ScreenBackground } from "@/components/ui";
import { getEvaluateResult } from "@/lib/evaluate-store";
import { fonts, useTheme } from "@/lib/theme";
import type { StoredEvaluateResult } from "@/types/evaluate";

/**
 * Results screen (Task 23): reads the evaluation result stashed by
 * `run-rules.tsx` via `mobile/lib/evaluate-store.ts` and renders matched
 * rules grouped by category — already pre-grouped and sorted by strength
 * descending server-side by `POST /evaluate` (see
 * `backend/app/routers/evaluate.py`), but each group is re-sorted
 * defensively here, mirroring `frontend/components/rules/ResultsView.tsx`'s
 * (Task 16) identical defensive re-sort.
 */
function ResultsScreenContent() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { theme } = useTheme();
  const c = theme.colors;

  const stored: StoredEvaluateResult | null = useMemo(
    () => (id ? getEvaluateResult(id) ?? null : null),
    [id],
  );

  if (!stored) {
    return (
      <ScreenBackground style={styles.center}>
        <Text style={[styles.emptyText, { color: c.foreground }]}>No results to show yet.</Text>
        <Button
          style={styles.actionButton}
          textStyle={styles.actionButtonText}
          onPress={() => router.push(`/(tabs)/kundlis/${id}/run-rules`)}
          testID="go-to-run-rules-button"
        >
          Run the rules first
        </Button>
      </ScreenBackground>
    );
  }

  const categoryEntries = Object.entries(stored.results);

  return (
    <ScreenBackground>
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={[styles.divisionalChart, { color: c.foreground }]}>
        Divisional chart: <Text style={styles.divisionalChartValue}>{stored.divisionalChart}</Text>
      </Text>

      {categoryEntries.length === 0 ? (
        <Text style={[styles.emptyText, { color: c.foreground }]}>No rules matched this chart.</Text>
      ) : (
        categoryEntries.map(([categoryName, rules]) => (
          <View key={categoryName} style={styles.categorySection}>
            <Text style={[styles.categoryTitle, { color: c.foreground, fontFamily: fonts.serif }]}>{categoryName}</Text>
            <View style={styles.cardList}>
              {[...rules]
                .sort((a, b) => b.strength - a.strength)
                .map((rule) => (
                  <ResultCard key={rule.id} rule={rule} />
                ))}
            </View>
          </View>
        ))
      )}

      <Button
        style={styles.actionButton}
        textStyle={styles.actionButtonText}
        onPress={() => router.push(`/(tabs)/kundlis/${id}/run-rules`)}
        testID="run-again-button"
      >
        Run again
      </Button>
    </ScrollView>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 20 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 16, gap: 12 },
  divisionalChart: { fontSize: 13, opacity: 0.7 },
  divisionalChartValue: { fontWeight: "700", opacity: 1 },
  categorySection: { gap: 10 },
  categoryTitle: { fontSize: 17, fontWeight: "700" },
  cardList: { gap: 10 },
  emptyText: { fontSize: 14, opacity: 0.6, textAlign: "center" },
  actionButton: { paddingVertical: 12 },
  actionButtonText: { fontWeight: "600", fontSize: 14 },
});

export default function ResultsScreen() {
  return (
    <FeatureGateNative feature="rule_engine" title="The rules engine" whenHidden="notice">
      <ResultsScreenContent />
    </FeatureGateNative>
  );
}
