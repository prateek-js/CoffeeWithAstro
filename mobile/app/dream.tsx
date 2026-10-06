import { FeatureGateNative } from "@/components/feature-flags/FeatureGateNative";
import { Stack, useRouter } from "expo-router";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DreamInterpreterNative } from "@/components/dream/DreamInterpreterNative";
import { useAuth } from "@/lib/auth";
import { useTheme } from "@/lib/theme";

/**
 * Dream Interpreter screen (TASK-010, Swapna Prasna) — the native
 * equivalent of the web Dream Interpreter page
 * (`frontend/app/dashboard/dream/page.tsx`). A Prasna reading is cast for
 * the dream moment, so no kundli is required: the screen is a top-level
 * authenticated route (alongside design-system.tsx), reached from the
 * kundli list header, and quota exhaustion is surfaced through the
 * DreamInterpreterNative's `onQuotaExhausted` callback.
 */
function DreamScreenContent() {
  const { token } = useAuth();
  const { theme } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const c = theme.colors;

  return (
    <View style={[styles.container, { backgroundColor: c.background, paddingTop: insets.top }]}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={[styles.backButton, { borderColor: c.border }]}
          testID="dream-back"
        >
          <Text style={{ color: c.foreground, fontSize: 14 }}>Back</Text>
        </TouchableOpacity>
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
  backButton: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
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
