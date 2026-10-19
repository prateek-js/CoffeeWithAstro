import { useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, Text, View } from "react-native";

import { FeatureGateNative } from "@/components/feature-flags/FeatureGateNative";
import { RuleCardNative } from "@/components/rules/RuleCardNative";
import { Button, ScreenBackground, SectionHeading } from "@/components/ui";
import { listCategories, listRules, type CategoryData, type RuleData } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { bucketRules, categoryLabel, categoryNameMap } from "@/lib/rules-browser";
import { useTheme } from "@/lib/theme";

/**
 * Rules browser (read-only; native counterpart of web's `/dashboard/rules`
 * list without the builder): "Your rules" and "Admin rules" with category,
 * sentiment and strength. Visibility is decided by FastAPI (own + admin
 * rules, PREMIUM admin rules only for PREMIUM callers); the condition tree is
 * never shown.
 */
function RulesBrowserContent() {
  const { token, user } = useAuth();
  const { theme } = useTheme();
  const c = theme.colors;
  const router = useRouter();

  const [rules, setRules] = useState<RuleData[]>([]);
  const [categories, setCategories] = useState<CategoryData[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    setError(null);
    try {
      const [fetchedRules, fetchedCategories] = await Promise.all([
        listRules(token),
        listCategories(token).catch(() => [] as CategoryData[]),
      ]);
      setRules(fetchedRules);
      setCategories(fetchedCategories);
    } catch {
      setError("Failed to load rules. Please try again.");
    }
  }, [token]);

  useEffect(() => {
    (async () => {
      setLoading(true);
      await load();
      setLoading(false);
    })();
  }, [load]);

  const names = useMemo(() => categoryNameMap(categories), [categories]);
  const { mine, admin } = useMemo(() => bucketRules(rules, user?.id), [rules, user?.id]);

  if (loading) {
    return (
      <ScreenBackground style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator color={c.primary} testID="rules-loading" />
      </ScreenBackground>
    );
  }

  const section = (title: string, items: RuleData[], testID: string, empty: string) => (
    <View style={{ gap: 8 }} testID={testID}>
      <SectionHeading as="h2" title={title} />
      {items.length === 0 ? (
        <Text style={{ color: c.foreground, opacity: 0.6, fontSize: 14 }}>{empty}</Text>
      ) : (
        items.map((rule) => (
          <RuleCardNative
            key={rule.id}
            rule={rule}
            categoryName={categoryLabel(rule, names)}
            onPress={() => router.push(`/(tabs)/kundlis/rules/${rule.id}`)}
          />
        ))
      )}
    </View>
  );

  return (
    <ScreenBackground>
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 20 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await load();
              setRefreshing(false);
            }}
            tintColor={c.foreground}
          />
        }
      >
        {error ? (
          <View style={{ gap: 12 }}>
            <Text style={{ color: c.danger }} testID="rules-error">
              {error}
            </Text>
            <Button variant="outline" onPress={() => load()} testID="rules-retry">
              Try again
            </Button>
          </View>
        ) : (
          <>
            {section("Your rules", mine, "rules-mine", "You have no personal rules yet. Create them on the web app.")}
            {section("Admin rules", admin, "rules-admin", "No admin rules available.")}
          </>
        )}
      </ScrollView>
    </ScreenBackground>
  );
}

export default function RulesBrowserScreen() {
  return (
    <FeatureGateNative feature="rule_engine" title="The rules engine" whenHidden="notice">
      <RulesBrowserContent />
    </FeatureGateNative>
  );
}
