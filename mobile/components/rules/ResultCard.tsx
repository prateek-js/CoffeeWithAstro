import { StyleSheet, Text, View } from "react-native";

import { SENTIMENT_COLORS, SENTIMENT_LABEL } from "@/lib/sentiment";
import type { MatchedRule } from "@/types/evaluate";

export interface ResultCardProps {
  rule: MatchedRule;
}

/**
 * A single matched-rule card on the mobile results screen (Task 23) —
 * mirrors `frontend/components/rules/ResultsView.tsx`'s inline
 * `MatchedRuleCard` (Task 16): name + admin badge, a color-coded sentiment
 * badge, strength, and summary. Reimplemented with RN `View`/`Text` instead
 * of DOM/Tailwind, since RN has no DOM to reuse (per Task 22's scope note
 * that web SVG/DOM chart components are re-implemented natively, applied
 * here to the analogous rules-results surface).
 */
export function ResultCard({ rule }: ResultCardProps) {
  const sentimentColors = SENTIMENT_COLORS[rule.sentiment];

  return (
    <View style={styles.card} testID={`result-card-${rule.id}`}>
      <View style={styles.header}>
        <Text style={styles.name}>{rule.name}</Text>
        {rule.is_admin_rule && (
          <View style={styles.adminBadge}>
            <Text style={styles.adminBadgeText}>Admin</Text>
          </View>
        )}
      </View>
      <View style={styles.metaRow}>
        <View style={[styles.sentimentBadge, { backgroundColor: sentimentColors.background }]}>
          <Text style={[styles.sentimentBadgeText, { color: sentimentColors.text }]}>
            {SENTIMENT_LABEL[rule.sentiment]}
          </Text>
        </View>
        <Text style={styles.strength}>Strength: {rule.strength}</Text>
      </View>
      <Text style={styles.summary}>{rule.summary}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.1)",
    borderRadius: 10,
    padding: 12,
    gap: 8,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 8,
  },
  name: { fontSize: 15, fontWeight: "600", flexShrink: 1 },
  adminBadge: {
    backgroundColor: "#dbeafe",
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  adminBadgeText: { fontSize: 11, fontWeight: "600", color: "#1e40af" },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  sentimentBadge: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  sentimentBadgeText: { fontSize: 11, fontWeight: "600" },
  strength: { fontSize: 12, opacity: 0.7 },
  summary: { fontSize: 13, opacity: 0.85 },
});
