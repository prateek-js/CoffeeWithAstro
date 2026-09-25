import { useCallback, useMemo, useState } from "react";
import { useFocusEffect } from "expo-router";
import { StyleSheet, Text, View } from "react-native";

import { getSubscription } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useTheme } from "@/lib/theme";

/**
 * Native port of `frontend/components/subscription/UserSubscriptionStatus.tsx`,
 * scoped to TASK-028: a compact tier + credit badge only (no purchase modal,
 * no upgrade CTA — those land with the `/upgrade` screen in TASK-029).
 * Refetches on screen focus so it reflects a purchase made elsewhere.
 */
export function UserSubscriptionStatusNative() {
  const { token } = useAuth();
  const { theme } = useTheme();
  const c = theme.colors;
  const styles = useMemo(() => getStyles(c), [c]);

  const [tier, setTier] = useState<"FREE" | "PREMIUM" | null>(null);
  const [tokenBalance, setTokenBalance] = useState<number | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!token) return;
      let cancelled = false;
      (async () => {
        try {
          const data = await getSubscription(token);
          if (!cancelled) {
            setTier(data.tier);
            setTokenBalance(data.tokenBalance);
          }
        } catch {
          // Degrade gracefully, mirroring web's silent-fail behavior.
        }
      })();
      return () => {
        cancelled = true;
      };
    }, [token]),
  );

  if (tier === null || tokenBalance === null) {
    return null;
  }

  const isPremium = tier === "PREMIUM";

  return (
    <View style={styles.row} testID="subscription-status-badge">
      <View
        style={[
          styles.tierPill,
          isPremium
            ? { borderColor: c.warning, backgroundColor: `${c.warning}26` }
            : { borderColor: c.border, backgroundColor: c.surface },
        ]}
        testID="subscription-tier-badge"
      >
        <Text style={[styles.tierText, { color: isPremium ? c.warning : c.foreground }]}>
          {isPremium ? "⭐ PREMIUM" : "FREE"}
        </Text>
      </View>

      <View style={[styles.creditPill, { borderColor: c.border, backgroundColor: c.surface }]} testID="subscription-credit-badge">
        <Text style={[styles.creditIcon, { color: c.accent }]}>🪙</Text>
        <Text style={[styles.creditText, { color: c.foreground }]}>{tokenBalance.toLocaleString()}</Text>
      </View>
    </View>
  );
}

const getStyles = (c: ReturnType<typeof useTheme>["theme"]["colors"]) =>
  StyleSheet.create({
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
    },
    tierPill: {
      borderRadius: 999,
      borderWidth: 1,
      paddingHorizontal: 8,
      paddingVertical: 3,
    },
    tierText: {
      fontSize: 11,
      fontWeight: "700",
    },
    creditPill: {
      flexDirection: "row",
      alignItems: "center",
      gap: 3,
      borderRadius: 999,
      borderWidth: 1,
      paddingHorizontal: 8,
      paddingVertical: 3,
    },
    creditIcon: {
      fontSize: 11,
    },
    creditText: {
      fontSize: 11,
      fontWeight: "600",
    },
  });
