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
  /**
   * What a HIDDEN feature renders. "nothing" suits a block inside a screen
   * whose entry point is removed elsewhere; "notice" suits a whole screen a
   * user can still reach (deep link, stale navigation) and lays every
   * blocked state out as a full-screen notice.
   */
  whenHidden?: "nothing" | "notice";
  children: ReactNode;
}

/**
 * Native counterpart of web's `FeatureGate`: renders `children` only when the
 * feature is available; otherwise an upgrade prompt (PREMIUM, non-premium
 * user) or a "temporarily unavailable" notice (DISABLED). Hidden/pending
 * features render nothing - callers also drop the feature's nav entry.
 */
export function FeatureGateNative({ feature, title, whenHidden = "nothing", children }: FeatureGateNativeProps) {
  const { access } = useFeature(feature);
  const { theme } = useTheme();
  const router = useRouter();
  const c = theme.colors;

  if (access === "available") return <>{children}</>;

  const page = whenHidden === "notice";
  // A full-screen page needs its own background and padding; an inline block does not.
  const wrap = (node: ReactNode) =>
    page ? <View style={[styles.page, { backgroundColor: c.background }]}>{node}</View> : node;

  if (access === "locked") {
    return wrap(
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
      </View>,
    );
  }

  if (access === "disabled") {
    return wrap(
      <View style={[styles.box, { borderColor: c.border, backgroundColor: c.surfaceMuted }]} testID={`feature-disabled-${feature}`}>
        <Text style={[styles.title, { color: c.foreground }]}>{title} is temporarily unavailable</Text>
        <Text style={[styles.body, { color: c.foreground }]}>We&apos;ve switched it off for now. Please check back soon.</Text>
      </View>,
    );
  }

  if (access === "hidden" && page) {
    return wrap(
      <View style={[styles.box, { borderColor: c.border, backgroundColor: c.surfaceMuted }]} testID={`feature-hidden-${feature}`}>
        <Text style={[styles.title, { color: c.foreground }]}>This screen isn&apos;t available right now</Text>
        <Text style={[styles.body, { color: c.foreground }]}>{title} has been turned off. Please check back later.</Text>
      </View>,
    );
  }

  // hidden (inline) and pending: render nothing. On a page, pending shows the
  // bare background so there is no flash of content or of a notice.
  return page ? <View style={[styles.page, { backgroundColor: c.background }]} /> : null;
}

/**
 * Renders a link/button that leads to a feature, unless that feature is
 * hidden (or its state is still loading, so a hidden entry never flashes).
 * Locked and disabled features keep their entry: the destination explains why.
 */
export function FeatureEntryNative({ feature, children }: { feature: FeatureKey; children: ReactNode }) {
  const { access } = useFeature(feature);
  if (access === "hidden" || access === "pending") return null;
  return <>{children}</>;
}

const styles = StyleSheet.create({
  page: { flex: 1, padding: 16 },
  box: { gap: 8, padding: 16, borderRadius: 10, borderWidth: 1 },
  title: { fontSize: 16, fontWeight: "700" },
  body: { fontSize: 13, opacity: 0.75 },
  button: { alignSelf: "flex-start", paddingVertical: 8, paddingHorizontal: 14, borderRadius: 6 },
  buttonText: { fontSize: 13, fontWeight: "600" },
});
