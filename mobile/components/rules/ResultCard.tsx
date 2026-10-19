import { StyleSheet, Text, View } from "react-native";

import { Badge, Card } from "@/components/ui";
import { SENTIMENT_BADGE_VARIANT, SENTIMENT_LABEL } from "@/lib/sentiment";
import { useTheme } from "@/lib/theme";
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
  const { theme } = useTheme();
  const c = theme.colors;

  return (
    <Card style={styles.card} testID={`result-card-${rule.id}`}>
      <View style={styles.header}>
        <Text style={[styles.name, { color: c.foreground }]}>{rule.name}</Text>
        {rule.is_admin_rule && <Badge variant="primary">Admin</Badge>}
      </View>
      <View style={styles.metaRow}>
        <Badge variant={SENTIMENT_BADGE_VARIANT[rule.sentiment]}>{SENTIMENT_LABEL[rule.sentiment]}</Badge>
        <Text style={[styles.strength, { color: c.foreground }]}>Strength: {rule.strength}</Text>
      </View>
      <Text style={[styles.summary, { color: c.foreground }]}>{rule.summary}</Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { padding: 12, gap: 8 },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 8,
  },
  name: { fontSize: 15, fontWeight: "600", flexShrink: 1 },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  strength: { fontSize: 12, opacity: 0.7 },
  summary: { fontSize: 13, opacity: 0.85 },
});
