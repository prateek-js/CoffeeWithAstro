import { useRouter } from "expo-router";
import type { ReactNode } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { useFeature } from "@/lib/feature-flags-context";
import type { FeatureKey } from "@/lib/feature-flags";
import { useTheme } from "@/lib/theme";

export interface FeatureGateNativeProps {
  feature: FeatureKey;
  /** Shown in the locked / unavailable notices, e.g. "Navatara Chakra". */
  title: string;
  children: ReactNode;
}

/**
 * Native counterpart of web's `FeatureGate`: renders `children` only when the
 * feature is available; otherwise an upgrade prompt (PREMIUM, non-premium
 * user) or a "temporarily unavailable" notice (DISABLED). Hidden/pending
 * features render nothing - callers also drop the feature's nav entry.
 */
export function FeatureGateNative({ feature, title, children }: FeatureGateNativeProps) {
  const { access } = useFeature(feature);
  const { theme } = useTheme();
  const router = useRouter();
  const c = theme.colors;

  if (access === "available") return <>{children}</>;

  if (access === "locked") {
    return (
      <View style={[styles.box, { borderColor: c.primary, backgroundColor: c.surface }]} testID={`feature-locked-${feature}`}>
        <Text style={[styles.title, { color: c.foreground }]}>{title} is a Premium feature</Text>
        <Text style={[styles.body, { color: c.foreground }]}>Upgrade to Premium to unlock it.</Text>
        <TouchableOpacity
          onPress={() => router.push("/upgrade")}
          style={[styles.button, { backgroundColor: c.primary }]}
          accessibilityRole="button"
          testID={`feature-upgrade-${feature}`}
        >
          <Text style={[styles.buttonText, { color: c.primaryForeground }]}>See Premium plans</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (access === "disabled") {
    return (
      <View style={[styles.box, { borderColor: c.border, backgroundColor: c.surfaceMuted }]} testID={`feature-disabled-${feature}`}>
        <Text style={[styles.title, { color: c.foreground }]}>{title} is temporarily unavailable</Text>
        <Text style={[styles.body, { color: c.foreground }]}>We&apos;ve switched it off for now. Please check back soon.</Text>
      </View>
    );
  }

  return null;
}

const styles = StyleSheet.create({
  box: { gap: 8, padding: 16, borderRadius: 10, borderWidth: 1 },
  title: { fontSize: 16, fontWeight: "700" },
  body: { fontSize: 13, opacity: 0.75 },
  button: { alignSelf: "flex-start", paddingVertical: 8, paddingHorizontal: 14, borderRadius: 6 },
  buttonText: { fontSize: 13, fontWeight: "600" },
});
