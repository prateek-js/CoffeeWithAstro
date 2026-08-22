import { useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

export interface UpgradePromptProps {
  title: string;
  message: string;
  ctaLabel?: string;
  testID?: string;
}

/**
 * Reusable upgrade/token-purchase prompt banner (Task 23). The CTA is a
 * non-functional placeholder — tapping it swaps the button for a "Coming
 * soon" message rather than opening any real purchase flow, mirroring
 * `frontend/components/subscription/TokenPurchaseModal.tsx`'s (Task 21)
 * identical "Coming soon" pattern; no payment gateway exists yet on either
 * platform. Styled after the inline "free-tier limit reached" banner
 * `mobile/app/(tabs)/kundlis/new.tsx` introduced in Task 22, factored out
 * here so the AI chat screen (and any future mobile surface hitting a
 * subscription limit) can reuse it instead of duplicating the markup.
 */
export function UpgradePrompt({ title, message, ctaLabel = "Buy tokens", testID }: UpgradePromptProps) {
  const [tapped, setTapped] = useState(false);

  return (
    <View style={styles.banner} testID={testID}>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.message}>{message}</Text>
      {tapped ? (
        <Text style={styles.comingSoon}>Coming soon</Text>
      ) : (
        <TouchableOpacity
          style={styles.button}
          onPress={() => setTapped(true)}
          testID={testID ? `${testID}-cta` : undefined}
        >
          <Text style={styles.buttonText}>{ctaLabel}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    backgroundColor: "#fef3c7",
    borderRadius: 10,
    padding: 12,
    gap: 6,
    marginHorizontal: 16,
    marginTop: 12,
  },
  title: { fontWeight: "700", fontSize: 14 },
  message: { fontSize: 13, opacity: 0.85 },
  button: {
    alignSelf: "flex-start",
    backgroundColor: "#111",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginTop: 4,
  },
  buttonText: { color: "#fff", fontWeight: "600", fontSize: 13 },
  comingSoon: { fontSize: 13, fontWeight: "600", opacity: 0.7, marginTop: 4 },
});
