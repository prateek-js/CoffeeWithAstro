import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { createKundli, getAppSettings, isKundliLimitReached } from "@/lib/api";
import { useActiveKundli } from "@/lib/active-kundli";
import { useAuth } from "@/lib/auth";
import { FREE_TIER_KUNDLI_LIMIT } from "@/lib/config";
import type { KundliInput } from "@/lib/kundli-validation";
import { KundliFormNative } from "@/components/kundli/KundliFormNative";
import { ChartLimitCounterNative } from "@/components/subscription/ChartLimitCounterNative";
import { withAlpha } from "@/components/ui";
import { useTheme } from "@/lib/theme";

/**
 * New-kundli form (Task 22 acceptance criteria: "Adding a new kundli
 * creates it via the API; free-user limit ... shows upgrade prompt").
 *
 * Plain `TextInput`s for date/time (`YYYY-MM-DD` / `HH:MM`) rather than a
 * native date/time picker — kept deliberately dependency-free for this
 * task's scope; `validateKundliInput` (ported from
 * `frontend/lib/kundli-validation.ts`) gives the same inline format errors
 * as the web form before a submit is even attempted.
 */
export default function NewKundliScreen() {
  const { token } = useAuth();
  const { setActiveKundliId, reload } = useActiveKundli();
  const { theme } = useTheme();
  const c = theme.colors;
  const router = useRouter();

  const [limitReached, setLimitReached] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [maxFreeKundlis, setMaxFreeKundlis] = useState(FREE_TIER_KUNDLI_LIMIT);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const settings = await getAppSettings();
        if (!cancelled) setMaxFreeKundlis(settings.maxFreeKundlis);
      } catch {
        // Keep the FREE_TIER_KUNDLI_LIMIT fallback already in state.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const onSubmit = async (input: KundliInput) => {
    if (!token) return;

    setSubmitError(null);
    setLimitReached(false);
    try {
      const kundli = await createKundli(token, input);
      setActiveKundliId(kundli.id);
      reload();
      router.replace(`/(tabs)/kundlis/${kundli.id}`);
    } catch (err) {
      if (isKundliLimitReached(err)) {
        setLimitReached(true);
      } else {
        setSubmitError("Failed to create kundli. Please try again.");
      }
    }
  };

  return (
    <KundliFormNative
      submitLabel="Save Kundli"
      submittingLabel="Saving…"
      onSubmit={onSubmit}
      submitError={submitError}
      header={
        <>
          {/* TASK-030: proactive free-tier chart-limit counter — sits alongside
              (not instead of) the reactive 403 banner below. */}
          <ChartLimitCounterNative />

          {limitReached && (
            <View
              style={[
                styles.upgradeBanner,
                {
                  backgroundColor: withAlpha(c.warning, 0.15),
                  borderColor: withAlpha(c.warning, 0.3),
                  borderRadius: theme.radii.md,
                },
              ]}
              testID="kundli-limit-banner"
            >
              <Text style={[styles.upgradeTitle, { color: c.foreground }]}>Free-tier limit reached</Text>
              <Text style={[styles.upgradeText, { color: c.foreground }]}>
                Free accounts can save up to {maxFreeKundlis} kundlis. Upgrade to Premium from
                the CoffeeWithAstro web app for unlimited kundlis.
              </Text>
            </View>
          )}
        </>
      }
    />
  );
}

const styles = StyleSheet.create({
  upgradeBanner: {
    borderWidth: 1,
    padding: 12,
    gap: 4,
  },
  upgradeTitle: { fontWeight: "700", fontSize: 14 },
  upgradeText: { fontSize: 13, opacity: 0.8 },
});
