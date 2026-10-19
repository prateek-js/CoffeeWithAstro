import { FeatureGateNative } from "@/components/feature-flags/FeatureGateNative";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DreamInterpreterNative } from "@/components/dream/DreamInterpreterNative";
import { useAuth } from "@/lib/auth";
import { useTheme } from "@/lib/theme";

/**
 * Dream Interpreter screen (TASK-010, Swapna Prasna) — the native
 * equivalent of the web Dream Interpreter page
 * (`frontend/app/dashboard/dream/page.tsx`). A Prasna reading is cast for
 * the dream moment, so no kundli is required: the screen is a top-level
 * tab (web's Dream Oracle), and quota exhaustion is surfaced through the
 * DreamInterpreterNative's `onQuotaExhausted` callback.
 */
function DreamScreenContent() {
  const { token } = useAuth();
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();

  const c = theme.colors;

  return (
    <View style={[styles.container, { backgroundColor: c.background, paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: c.foreground }]}>Dream Interpreter</Text>
      </View>
      <Text style={[styles.intro, { color: c.foreground }]}>
        Swapna Prasna reads a dream as an omen cast at the moment it occurred
        — the night&rsquo;s eight Yamas, counted from sunset, give the dream
        its classical weight.
      </Text>
      <DreamInterpreterNative token={token} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  title: { fontSize: 20, fontWeight: "600", flex: 1 },
  intro: {
    fontSize: 13,
    lineHeight: 18,
    opacity: 0.7,
    paddingHorizontal: 16,
    marginBottom: 8,
  },
});

export default function DreamScreen() {
  return (
    <FeatureGateNative feature="dream_oracle" title="Dream Interpreter" whenHidden="notice">
      <DreamScreenContent />
    </FeatureGateNative>
  );
}
