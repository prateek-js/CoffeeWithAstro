import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useFocusEffect } from "expo-router";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { listKundlis } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useFeature } from "@/lib/feature-flags-context";
import { buildCosmicAlerts, type AlertTone } from "@/lib/cosmic-alerts-core";
import { snapshotTimestamp } from "@/lib/transit-snapshot";
import { useTransitSnapshot } from "@/lib/use-transit-snapshot";
import { useTheme } from "@/lib/theme";

const TONE_DOT_ROLE = {
  good: "success",
  caution: "danger",
  info: "accent",
} as const satisfies Record<AlertTone, "success" | "danger" | "accent">;

/**
 * Native port of web's BUG-018 "Your cosmic alerts" block
 * (`frontend/components/dashboard/CosmicSky.tsx`): up to five short personalised
 * transit lines for the most recent kundli, from the same backend
 * `GET /transit-snapshot/{id}` the per-kundli Transit screen uses.
 *
 * Mobile deviations from web (mirroring the TASK-027 deviations note):
 * - Web mounts this on the dashboard home with the active-kundli cookie; mobile
 *   has neither, so the card self-fetches the kundli list and uses the most
 *   recent one, labelled as such and tappable into its chart screen.
 * - The radar tiles stay web-only (they need `lib/planet-status.ts`, which is
 *   not ported).
 * - Gated on the `transit_chart` feature like web's alerts block: hidden or
 *   still-loading flags render nothing.
 */
export function CosmicAlertsCardNative() {
  const { token } = useAuth();
  const { theme } = useTheme();
  const c = theme.colors;
  const styles = useMemo(() => getStyles(c), [c]);
  const router = useRouter();
  const { access } = useFeature("transit_chart");

  const [kundliId, setKundliId] = useState<string | null>(null);
  const [kundliName, setKundliName] = useState<string | null>(null);
  const [now, setNow] = useState<Date | null>(null);

  // "Now" only needs minute resolution: set once on mount, like web's
  // CosmicSky (a setState inside the useFocusEffect callback would be a
  // render-phase update under the focus-effect contract and loop).
  useEffect(() => {
    setNow(new Date());
  }, []);

  // Refetch the kundli list on focus so a chart created or deleted elsewhere
  // is reflected. State updates happen only after awaits (never synchronously
  // in the callback).
  useFocusEffect(
    useCallback(() => {
      if (!token) return;
      let cancelled = false;
      (async () => {
        try {
          const kundlis = await listKundlis(token);
          if (!cancelled) {
            setKundliId(kundlis[0]?.id ?? null);
            setKundliName(kundlis[0]?.name ?? null);
          }
        } catch {
          if (!cancelled) {
            setKundliId(null);
            setKundliName(null);
          }
        }
      })();
      return () => {
        cancelled = true;
      };
    }, [token]),
  );

  const { snapshot, status } = useTransitSnapshot({
    kundliId: kundliId ?? "",
    timestamp: now ? snapshotTimestamp(now) : 0,
    enabled: Boolean(kundliId && now),
    debounceMs: 0,
  });

  const alerts = useMemo(
    () => (snapshot && now ? buildCosmicAlerts(snapshot, now) : []),
    [snapshot, now],
  );

  if (access === "hidden" || access === "pending") return null;
  if (!token || !kundliId) return null;

  let body: React.JSX.Element;
  if (status === "error") {
    body = (
      <Text style={[styles.body, { color: c.foreground, opacity: 0.7 }]} testID="cosmic-alerts-unavailable">
        Personalised alerts are unavailable right now.
      </Text>
    );
  } else if (alerts.length === 0) {
    body = (
      <View style={styles.loadingRow}>
        <ActivityIndicator size="small" color={c.primary} />
        <Text style={[styles.body, { color: c.foreground, opacity: 0.7 }]}>Reading the sky…</Text>
      </View>
    );
  } else {
    body = (
      <View style={styles.alertList}>
        {alerts.map((alert) => (
          <View key={alert.id} style={styles.alertRow} testID={`cosmic-alert-${alert.id}`}>
            <View style={[styles.dot, { backgroundColor: c[TONE_DOT_ROLE[alert.tone]] }]} />
            <Text style={[styles.alertText, { color: c.foreground }]}>{alert.text}</Text>
          </View>
        ))}
      </View>
    );
  }

  return (
    <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]} testID="cosmic-alerts-card">
      <Text style={[styles.tag, { color: c.foreground }]} numberOfLines={1}>
        Your cosmic alerts{kundliName ? ` · ${kundliName}` : ""}
      </Text>

      {body}

      <TouchableOpacity
        style={styles.linkRow}
        onPress={() => router.push(`/(tabs)/kundlis/${kundliId}/chart`)}
        testID="cosmic-alerts-open-transit"
      >
        <Text style={[styles.linkText, { color: c.accent }]}>Open Transit →</Text>
      </TouchableOpacity>
    </View>
  );
}

const getStyles = (c: ReturnType<typeof useTheme>["theme"]["colors"]) =>
  StyleSheet.create({
    card: {
      borderRadius: 12,
      borderWidth: StyleSheet.hairlineWidth,
      padding: 14,
      gap: 10,
    },
    tag: { fontSize: 11, fontWeight: "700", letterSpacing: 1 },
    body: { fontSize: 12 },
    loadingRow: { flexDirection: "row", alignItems: "center", gap: 8 },
    alertList: { gap: 8 },
    alertRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
    dot: { width: 8, height: 8, borderRadius: 4, marginTop: 5 },
    alertText: { fontSize: 12, lineHeight: 18, flex: 1 },
    linkRow: { alignSelf: "flex-start" },
    linkText: { fontSize: 12, fontWeight: "600" },
  });
