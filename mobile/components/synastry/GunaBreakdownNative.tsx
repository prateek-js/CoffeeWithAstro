import { StyleSheet, Text, View, type DimensionValue } from "react-native";

import { useTheme } from "@/lib/theme";

/**
 * Native 8-factor Ashta Koota breakdown for the Synastry screen (Task 39)
 * — the React Native port of `frontend/components/synastry/GunaBreakdown.tsx`
 * (Task 29): one row per factor with a score/max label and a proportional
 * bar, plus the total score out of 36 and its percentage. All colors come
 * from the active theme.
 */
export interface SynastryFactor {
  score: number;
  max_score: number;
  insight: string;
}

export interface GunaBreakdownNativeProps {
  breakdown: Record<string, SynastryFactor>;
  totalScore: number;
  maxScore: number;
  percentage: number;
  moonA?: { sign_name?: string | null; nakshatra_name?: string | null } | null;
  moonB?: { sign_name?: string | null; nakshatra_name?: string | null } | null;
}

const FACTOR_ORDER = [
  "Varna",
  "Vashya",
  "Tara",
  "Yoni",
  "Graha Maitri",
  "Gana",
  "Bhakoot",
  "Nadi",
];

export function GunaBreakdownNative({
  breakdown,
  totalScore,
  maxScore,
  percentage,
  moonA,
  moonB,
}: GunaBreakdownNativeProps) {
  const c = useTheme().theme.colors;

  // Any factor the backend didn't return (defensive: the backend always
  // returns all 8) still renders, as an unscored 0/max row.
  const factors = FACTOR_ORDER.map((name) => ({
    name,
    factor: breakdown[name] ?? { score: 0, max_score: 0, insight: "" },
  }));

  return (
    <View
      style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}
      testID="guna-breakdown"
    >
      <View style={styles.headerRow}>
        <Text style={[styles.title, { color: c.foreground }]}>Ashta Koota breakdown</Text>
        <Text style={[styles.total, { color: c.foreground }]} testID="guna-total">
          <Text style={styles.totalScore}>{totalScore}</Text>
          <Text style={styles.totalMuted}> / {maxScore} </Text>
          <Text style={styles.totalMuted}>({percentage}%)</Text>
        </Text>
      </View>

      {(moonA?.sign_name || moonB?.sign_name) && (
        <Text style={[styles.moons, { color: c.foreground }]} testID="guna-moons">
          {moonA?.sign_name ?? "—"} Moon ({moonA?.nakshatra_name ?? "—"}) vs{" "}
          {moonB?.sign_name ?? "—"} Moon ({moonB?.nakshatra_name ?? "—"})
        </Text>
      )}

      <View style={styles.factorList} testID="guna-factors">
        {factors.map(({ name, factor }) => {
          const widthPct: DimensionValue =
            factor.max_score > 0
              ? (`${Math.min(100, (factor.score / factor.max_score) * 100)}%` as DimensionValue)
              : 0;
          return (
            <View key={name} style={styles.factor}>
              <View style={styles.factorHeader}>
                <Text style={[styles.factorName, { color: c.foreground }]}>{name}</Text>
                <Text style={[styles.factorScore, { color: c.foreground }]} testID={`guna-score-${name}`}>
                  {factor.score} / {factor.max_score}
                </Text>
              </View>
              <View
                style={[styles.barTrack, { backgroundColor: c.surfaceMuted }]}
                accessibilityLabel={`${name}: ${factor.score} of ${factor.max_score}`}
                testID={`guna-bar-${name}`}
              >
                <View
                  style={{
                    height: "100%",
                    borderRadius: 999,
                    backgroundColor: c.primary,
                    width: widthPct,
                  }}
                />
              </View>
              {factor.insight ? (
                <Text style={[styles.insight, { color: c.foreground }]}>{factor.insight}</Text>
              ) : null}
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 16,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 14,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
  },
  title: { fontSize: 17, fontWeight: "600" },
  total: { fontSize: 13 },
  totalScore: { fontSize: 20, fontWeight: "600" },
  totalMuted: { opacity: 0.6 },
  moons: { fontSize: 13, opacity: 0.7 },
  factorList: { gap: 12 },
  factor: { gap: 4 },
  factorHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
  },
  factorName: { fontSize: 14, fontWeight: "500" },
  factorScore: { fontSize: 13, opacity: 0.7 },
  barTrack: {
    height: 8,
    borderRadius: 999,
    overflow: "hidden",
    width: "100%",
  },
  insight: { fontSize: 12, opacity: 0.6 },
});
