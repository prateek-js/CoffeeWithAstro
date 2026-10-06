import { FeatureGateNative } from "@/components/feature-flags/FeatureGateNative";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo } from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { ResultCard } from "@/components/rules/ResultCard";
import { getEvaluateResult } from "@/lib/evaluate-store";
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

  const stored: StoredEvaluateResult | null = useMemo(
    () => (id ? getEvaluateResult(id) ?? null : null),
    [id],
  );

  if (!stored) {
    return (
      <View style={styles.center}>
        <Text style={styles.emptyText}>No results to show yet.</Text>
        <TouchableOpacity
          style={styles.actionButton}
          onPress={() => router.push(`/(tabs)/kundlis/${id}/run-rules`)}
          testID="go-to-run-rules-button"
        >
          <Text style={styles.actionButtonText}>Run the rules first</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const categoryEntries = Object.entries(stored.results);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.divisionalChart}>
        Divisional chart: <Text style={styles.divisionalChartValue}>{stored.divisionalChart}</Text>
      </Text>

      {categoryEntries.length === 0 ? (
        <Text style={styles.emptyText}>No rules matched this chart.</Text>
      ) : (
        categoryEntries.map(([categoryName, rules]) => (
          <View key={categoryName} style={styles.categorySection}>
            <Text style={styles.categoryTitle}>{categoryName}</Text>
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

      <TouchableOpacity
        style={styles.actionButton}
        onPress={() => router.push(`/(tabs)/kundlis/${id}/run-rules`)}
        testID="run-again-button"
      >
        <Text style={styles.actionButtonText}>Run again</Text>
      </TouchableOpacity>
    </ScrollView>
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
  actionButton: {
    backgroundColor: "#111",
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: "center",
  },
  actionButtonText: { color: "#fff", fontWeight: "600", fontSize: 14 },
});

export default function ResultsScreen() {
  return (
    <FeatureGateNative feature="rule_engine" title="The rules engine" whenHidden="notice">
      <ResultsScreenContent />
    </FeatureGateNative>
  );
}
