import { FeatureEntryNative } from "@/components/feature-flags/FeatureGateNative";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import { listKundlis, type Kundli } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { BiometricSettingsToggle } from "@/components/auth/BiometricSettingsToggle";
import { ThemeSwitcherNative } from "@/components/chrome/ThemeSwitcherNative";
import { MoonCycleCardNative } from "@/components/dashboard/MoonCycleCardNative";
import { CosmicAlertsCardNative } from "@/components/dashboard/CosmicAlertsCardNative";
import { ChartLimitCounterNative } from "@/components/subscription/ChartLimitCounterNative";
import { UserSubscriptionStatusNative } from "@/components/subscription/UserSubscriptionStatusNative";
import { useTheme } from "@/lib/theme";

/**
 * Kundli list screen (Task 22 acceptance criterion: "Kundli list screen
 * shows all kundlis for the authenticated user"; reskinned in Task 39 to
 * pull every color from the active theme via `useTheme()`, matching the
 * web reskin's token-driven palette — Task 25/26 parity). Fetches via
 * `GET /api/kundli` (`frontend/app/api/kundli/route.ts`), which already
 * scopes results to the caller (`where: { userId: session.user.id }`).
 *
 * The `ThemeSwitcherNative` pill-row in the header is the mobile home for
 * the app-wide 4-theme switcher (Task 39).
 */
export default function KundliListScreen() {
  const { token, user, signOut } = useAuth();
  const { theme } = useTheme();
  const router = useRouter();
  const [kundlis, setKundlis] = useState<Kundli[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const styles = getStyles(theme.colors);

  const load = useCallback(async () => {
    if (!token) return;
    setError(null);
    try {
      setKundlis(await listKundlis(token));
    } catch {
      setError("Failed to load your kundlis. Please try again.");
    }
  }, [token]);

  useEffect(() => {
    (async () => {
      setLoading(true);
      await load();
      setLoading(false);
    })();
  }, [load]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: theme.colors.background }]}>
        <ActivityIndicator color={theme.colors.primary} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={styles.headerText}>{user?.email}</Text>
          {/* TASK-028: persistent tier + credit badge, refetched on focus.
              TASK-029: tapping it opens the Upgrade & Credits screen. */}
          <TouchableOpacity
            onPress={() => router.push("/upgrade")}
            testID="subscription-status-link"
          >
            <UserSubscriptionStatusNative />
          </TouchableOpacity>
        </View>
        <TouchableOpacity onPress={signOut} testID="signout-button">
          <Text style={styles.signOut}>Sign out</Text>
        </TouchableOpacity>
      </View>

      <ThemeSwitcherNative />

      {/* Task 45: biometric unlock enable/disable — hidden entirely on
          devices without biometric hardware/enrollment. */}
      <BiometricSettingsToggle />

      {/* TASK-027: Moon Cycle Tracker widget, ported from web's
          `MoonCycleCard.tsx` — global/kundli-independent, so it sits above
          the per-kundli chrome and list below. */}
      <MoonCycleCardNative />

      {/* BUG-018 mobile port: personalised transit alerts for the most
          recent kundli (self-fetching, transit_chart-gated). */}
      <CosmicAlertsCardNative />

      {/* Task 40: native chrome-parity entry points, matching web's
          dashboard-nav placement of the Design System modal. */}
      <View style={styles.chromeRow}>
        <TouchableOpacity
          style={styles.chromeLink}
          onPress={() => router.push("/design-system")}
          testID="design-system-link"
        >
          <Text style={styles.chromeLinkText}>Design System</Text>
        </TouchableOpacity>
        {/* TASK-010: Dream Interpreter — no kundli required. */}
        <FeatureEntryNative feature="dream_oracle">
          <TouchableOpacity
            style={styles.chromeLink}
            onPress={() => router.push("/dream")}
            testID="dream-link"
          >
            <Text style={styles.chromeLinkText}>Dream Interpreter</Text>
          </TouchableOpacity>
        </FeatureEntryNative>
      </View>

      {/* TASK-030: proactive free-tier chart-limit counter, refetches on
          focus so it reflects a chart just created/deleted elsewhere. */}
      <ChartLimitCounterNative />

      {error && <Text style={styles.error}>{error}</Text>}

      <FlatList
        data={kundlis}
        keyExtractor={(item) => item.id}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={theme.colors.foreground}
          />
        }
        contentContainerStyle={kundlis.length === 0 ? styles.emptyList : styles.list}
        ListEmptyComponent={
          <Text style={styles.emptyText}>
            No kundlis yet. Tap &quot;+ New Kundli&quot; to create your first one.
          </Text>
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.row}
            onPress={() => router.push(`/(tabs)/kundlis/${item.id}`)}
            testID={`kundli-row-${item.id}`}
          >
            <Text style={styles.rowTitle}>{item.name}</Text>
            <Text style={styles.rowSubtitle}>
              {item.dateOfBirth.slice(0, 10)} · {item.timeOfBirth} · {item.placeOfBirth}
            </Text>
          </TouchableOpacity>
        )}
      />

      <TouchableOpacity
        style={styles.newButton}
        onPress={() => router.push("/(tabs)/kundlis/new")}
        testID="new-kundli-button"
      >
        <Text style={styles.newButtonText}>+ New Kundli</Text>
      </TouchableOpacity>
    </View>
  );
}

const getStyles = (c: ReturnType<typeof useTheme>["theme"]["colors"]) =>
  StyleSheet.create({
    container: { flex: 1, padding: 16, gap: 12 },
    center: { flex: 1, alignItems: "center", justifyContent: "center" },
    header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
    headerLeft: { flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 1 },
    headerText: { fontSize: 13, color: c.foreground, opacity: 0.7 },
    signOut: { color: c.danger, fontSize: 13, fontWeight: "600" },
    chromeRow: { flexDirection: "row", gap: 8 },
    chromeLink: {
      paddingVertical: 8,
      paddingHorizontal: 12,
      borderRadius: 8,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
    },
    chromeLinkText: { color: c.foreground, fontSize: 13, fontWeight: "500" },
    error: { color: c.danger, fontSize: 13 },
    list: { gap: 8 },
    row: {
      paddingVertical: 12,
      paddingHorizontal: 12,
      borderRadius: 8,
      backgroundColor: c.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
    },
    rowTitle: { fontSize: 16, fontWeight: "600", color: c.foreground },
    rowSubtitle: { fontSize: 13, color: c.foreground, opacity: 0.7, marginTop: 2 },
    emptyList: { flex: 1, alignItems: "center", justifyContent: "center" },
    emptyText: { fontSize: 14, color: c.foreground, opacity: 0.6, textAlign: "center" },
    newButton: {
      backgroundColor: c.primary,
      paddingVertical: 12,
      borderRadius: 8,
      alignItems: "center",
    },
    newButtonText: { color: c.primaryForeground, fontWeight: "600", fontSize: 15 },
  });
