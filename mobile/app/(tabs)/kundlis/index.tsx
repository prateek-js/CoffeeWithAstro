import { useRouter } from "expo-router";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import { useActiveKundli } from "@/lib/active-kundli";
import { useAuth } from "@/lib/auth";
import { BiometricSettingsToggle } from "@/components/auth/BiometricSettingsToggle";
import { ThemeSwitcherNative } from "@/components/chrome/ThemeSwitcherNative";
import { NotificationBellNative } from "@/components/notifications/NotificationBellNative";
import { MoonCycleCardNative } from "@/components/dashboard/MoonCycleCardNative";
import { CosmicAlertsCardNative } from "@/components/dashboard/CosmicAlertsCardNative";
import { ChartLimitCounterNative } from "@/components/subscription/ChartLimitCounterNative";
import { UserSubscriptionStatusNative } from "@/components/subscription/UserSubscriptionStatusNative";
import { Badge, Button, Card, ScreenBackground, SectionHeading } from "@/components/ui";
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
  const { user, signOut } = useAuth();
  const { theme } = useTheme();
  const router = useRouter();
  const { kundlis, activeKundli, loading, error, reload, setActiveKundliId } = useActiveKundli();
  const [refreshing, setRefreshing] = useState(false);

  const styles = getStyles(theme.colors);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await reload();
    setRefreshing(false);
  }, [reload]);

  const openChart = (id: string) => {
    setActiveKundliId(id);
    router.navigate("/(tabs)/chart");
  };

  if (loading && kundlis.length === 0) {
    return (
      <ScreenBackground style={styles.center}>
        <ActivityIndicator color={theme.colors.primary} />
      </ScreenBackground>
    );
  }

  return (
    <ScreenBackground style={styles.container}>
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
        <NotificationBellNative />
        <TouchableOpacity onPress={signOut} testID="signout-button">
          <Text style={styles.signOut}>Sign out</Text>
        </TouchableOpacity>
      </View>

      <ThemeSwitcherNative />

      <SectionHeading as="h2" title="Your Kundlis" />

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
          <Card onPress={() => openChart(item.id)} testID={`kundli-row-${item.id}`}>
            <View style={styles.rowHead}>
              <Text style={styles.rowTitle}>{item.name}</Text>
              {activeKundli?.id === item.id && (
                <Badge variant="primary" testID={`kundli-active-${item.id}`}>
                  Active
                </Badge>
              )}
            </View>
            <Text style={styles.rowSubtitle}>
              {item.dateOfBirth.slice(0, 10)} · {item.timeOfBirth} · {item.placeOfBirth}
            </Text>
            <Button
              variant="outline"
              size="sm"
              onPress={() => router.push(`/(tabs)/kundlis/${item.id}`)}
              style={styles.detailsButton}
              testID={`kundli-details-${item.id}`}
            >
              Details &amp; tools
            </Button>
          </Card>
        )}
      />

      <Button
        onPress={() => router.push("/(tabs)/kundlis/new")}
        style={styles.newButton}
        textStyle={styles.newButtonText}
        testID="new-kundli-button"
      >
        + New Kundli
      </Button>
    </ScreenBackground>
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
      borderRadius: 6,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
    },
    chromeLinkText: { color: c.foreground, fontSize: 13, fontWeight: "500" },
    error: { color: c.danger, fontSize: 13 },
    list: { gap: 8 },
    rowHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
    rowTitle: { fontSize: 16, fontWeight: "600", color: c.foreground, flexShrink: 1 },
    detailsButton: { alignSelf: "flex-start", marginTop: 8 },
    rowSubtitle: { fontSize: 13, color: c.foreground, opacity: 0.7, marginTop: 2 },
    emptyList: { flex: 1, alignItems: "center", justifyContent: "center" },
    emptyText: { fontSize: 14, color: c.foreground, opacity: 0.6, textAlign: "center" },
    newButton: { paddingVertical: 12 },
    newButtonText: { fontWeight: "600", fontSize: 15 },
  });
