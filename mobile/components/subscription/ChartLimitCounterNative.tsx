import { useCallback, useMemo, useState } from "react";
import { useFocusEffect } from "expo-router";
import { StyleSheet, Text, View } from "react-native";

import { getAppSettings, getSubscription, listKundlis } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useTheme } from "@/lib/theme";

/**
 * TASK-030: proactive free-tier chart-limit counter, mirroring web's
 * inline pill in `dashboard/kundlis/page.tsx` / `dashboard/kundlis/new/page.tsx`
 * (same binary at-limit condition, same copy — web has no "near limit"
 * warning state, so neither does this).
 *
 * Unlike web's copy-pasted server-component logic, this is a single
 * self-fetching component mounted on both the Kundlis list and the
 * new-Kundli form — it refetches on focus so it reflects a chart just
 * created or deleted elsewhere.
 */
export function ChartLimitCounterNative() {
  const { token } = useAuth();
  const { theme } = useTheme();
  const c = theme.colors;
  const styles = useMemo(() => getStyles(c), [c]);

  const [isPremium, setIsPremium] = useState<boolean | null>(null);
  const [maxFreeKundlis, setMaxFreeKundlis] = useState<number | null>(null);
  const [kundliCount, setKundliCount] = useState<number | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!token) return;
      let cancelled = false;
      (async () => {
        try {
          const [subscription, settings, kundlis] = await Promise.all([
            getSubscription(token),
            getAppSettings(),
            listKundlis(token),
          ]);
          if (cancelled) return;
          setIsPremium(subscription.tier === "PREMIUM");
          setMaxFreeKundlis(settings.maxFreeKundlis);
          setKundliCount(kundlis.length);
        } catch {
          // Degrade gracefully (2026-10 review fix): a failed refetch
          // clears the stale state so the counter hides itself — the
          // previous behavior silently kept showing the last good
          // numbers (e.g. a deleted chart's count) as if current.
          if (!cancelled) {
            setIsPremium(null);
            setMaxFreeKundlis(null);
            setKundliCount(null);
          }
        }
      })();
      return () => {
        cancelled = true;
      };
    }, [token]),
  );

  if (isPremium === null || maxFreeKundlis === null || kundliCount === null) {
    return null;
  }

  if (isPremium) {
    return (
      <View style={styles.row} testID="chart-limit-counter">
        <View
          style={[styles.pill, { borderColor: c.warning, backgroundColor: `${c.warning}26` }]}
          testID="chart-limit-pill"
        >
          <Text style={[styles.pillText, { color: c.warning }]}>
            ⭐ Unlimited Charts (Premium)
          </Text>
        </View>
      </View>
    );
  }

  const isAtLimit = kundliCount >= maxFreeKundlis;

  return (
    <View style={styles.row} testID="chart-limit-counter">
      <View
        style={[
          styles.pill,
          isAtLimit
            ? { borderColor: c.danger, backgroundColor: `${c.danger}1a` }
            : { borderColor: c.border, backgroundColor: c.surface },
        ]}
        testID="chart-limit-pill"
      >
        <Text style={[styles.pillText, { color: isAtLimit ? c.danger : c.foreground }]}>
          {kundliCount} / {maxFreeKundlis} Free Charts Used
        </Text>
      </View>
    </View>
  );
}

const getStyles = (c: ReturnType<typeof useTheme>["theme"]["colors"]) =>
  StyleSheet.create({
    row: { flexDirection: "row" },
    pill: {
      borderRadius: 999,
      borderWidth: 1,
      paddingHorizontal: 10,
      paddingVertical: 4,
    },
    pillText: { fontSize: 12, fontWeight: "600" },
  });
