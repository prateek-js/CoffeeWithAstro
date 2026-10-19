import { useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, Text, View } from "react-native";

import { FeatureGateNative } from "@/components/feature-flags/FeatureGateNative";
import { Badge, Card, ScreenBackground, SectionHeading } from "@/components/ui";
import { ApiError, getRule, listCategories, type RuleData } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { categoryLabel, categoryNameMap } from "@/lib/rules-browser";
import { SENTIMENT_BADGE_VARIANT, SENTIMENT_LABEL } from "@/lib/sentiment";
import { useTheme } from "@/lib/theme";

/**
 * Read-only rule detail. Shows what the web card and results view show for a
 * rule — name, category, sentiment, strength and the prediction summary —
 * and never the condition tree.
 */
function RuleDetailContent() {
  const { ruleId } = useLocalSearchParams<{ ruleId: string }>();
  const { token } = useAuth();
  const { theme } = useTheme();
  const c = theme.colors;

  const [rule, setRule] = useState<RuleData | null>(null);
  const [category, setCategory] = useState("Uncategorized");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token || !ruleId) return;
    let cancelled = false;
    (async () => {
      try {
        const data = await getRule(token, ruleId);
        const names = categoryNameMap(await listCategories(token).catch(() => []));
        if (cancelled) return;
        setRule(data);
        setCategory(categoryLabel(data, names));
      } catch (err) {
        if (cancelled) return;
        setError(
          err instanceof ApiError && (err.status === 403 || err.status === 404)
            ? "This rule is not available."
            : "Failed to load this rule. Please try again.",
        );
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token, ruleId]);

  if (error) {
    return (
      <ScreenBackground style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 16 }}>
        <Text style={{ color: c.danger }} testID="rule-error">
          {error}
        </Text>
      </ScreenBackground>
    );
  }

  if (!rule) {
    return (
      <ScreenBackground style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator color={c.primary} testID="rule-loading" />
      </ScreenBackground>
    );
  }

  return (
    <ScreenBackground>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }} testID="rule-detail">
        <SectionHeading as="h1" title={rule.name} />
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
          {rule.is_admin_rule && <Badge variant="primary">Admin</Badge>}
          <Badge variant="neutral">{category}</Badge>
          <Badge variant={SENTIMENT_BADGE_VARIANT[rule.sentiment]}>{SENTIMENT_LABEL[rule.sentiment]}</Badge>
          <Text style={{ color: c.foreground, opacity: 0.7, fontSize: 12 }}>Strength: {rule.strength}</Text>
        </View>
        <Card>
          <Text style={{ color: c.foreground, fontSize: 15, lineHeight: 22 }} testID="rule-summary">
            {rule.summary}
          </Text>
        </Card>
      </ScrollView>
    </ScreenBackground>
  );
}

export default function RuleDetailScreen() {
  return (
    <FeatureGateNative feature="rule_engine" title="The rules engine" whenHidden="notice">
      <RuleDetailContent />
    </FeatureGateNative>
  );
}
