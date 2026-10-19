import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, type ReactNode } from "react";
import { ActivityIndicator, Text, View } from "react-native";

import { Button, GlassCard, ScreenBackground, withAlpha } from "@/components/ui";
import { useActiveKundli } from "@/lib/active-kundli";
import type { Kundli } from "@/lib/api";
import { fonts, useTheme } from "@/lib/theme";

/**
 * Shared wrapper for the tabs that act on "the active chart" (Daily Brew,
 * Birth Chart), mirroring web's redirect pages: it shows the active
 * kundli's name with a "Change" link to Saved Charts, or a create/retry
 * state when there is nothing to show. The list is refetched whenever the
 * tab gains focus so a chart just created or deleted elsewhere is reflected.
 */
export interface ActiveKundliGateProps {
  children: (kundli: Kundli) => ReactNode;
}

export function ActiveKundliGate({ children }: ActiveKundliGateProps) {
  const { theme } = useTheme();
  const c = theme.colors;
  const router = useRouter();
  const { activeKundli, loading, error, reload } = useActiveKundli();

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  if (loading && !activeKundli) {
    return (
      <ScreenBackground style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator color={c.primary} testID="active-kundli-loading" />
      </ScreenBackground>
    );
  }

  if (!activeKundli) {
    return (
      <ScreenBackground style={{ flex: 1, justifyContent: "center", padding: 16 }}>
        <GlassCard testID="active-kundli-empty" contentStyle={{ gap: 12, alignItems: "center" }}>
          <Text style={{ color: c.foreground, fontFamily: fonts.serif, fontSize: 18, fontWeight: "500" }}>
            {error ? "Couldn't load your charts" : "No birth chart yet"}
          </Text>
          <Text style={{ color: withAlpha(c.foreground, 0.7), textAlign: "center", fontSize: 14 }}>
            {error ?? "Create your first chart to unlock your Daily Brew and Birth Chart."}
          </Text>
          {error ? (
            <Button onPress={() => reload()} testID="active-kundli-retry">
              Try again
            </Button>
          ) : (
            <Button onPress={() => router.push("/(tabs)/kundlis/new")} testID="active-kundli-create">
              + New Kundli
            </Button>
          )}
        </GlassCard>
      </ScreenBackground>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <View
        testID="active-kundli-bar"
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          paddingHorizontal: 16,
          paddingVertical: 8,
          borderBottomWidth: 1,
          borderBottomColor: withAlpha(c.border, 0.6),
        }}
      >
        <Text style={{ color: c.foreground, fontFamily: fonts.serif, fontSize: 15, flexShrink: 1 }} numberOfLines={1}>
          {activeKundli.name}’s chart
        </Text>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Button
            variant="outline"
            size="sm"
            onPress={() => router.push(`/(tabs)/kundlis/${activeKundli.id}/edit`)}
            testID="active-kundli-edit"
          >
            Edit
          </Button>
          <Button
            variant="outline"
            size="sm"
            onPress={() => router.navigate("/(tabs)/kundlis")}
            testID="active-kundli-change"
          >
            Change
          </Button>
        </View>
      </View>
      {children(activeKundli)}
    </View>
  );
}
