import { useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

export interface UpgradePromptProps {
  title: string;
  message: string;
  ctaLabel?: string;
  /** Optional handler; when absent the CTA keeps the "Coming soon" placeholder behavior (Task 21/23). */
  onCtaPress?: () => void;
  /** Disables the CTA (e.g. while a purchase is in flight — a double-tap
   * must not initiate a second payment; 2026-10 review fix, Critical #2). */
  disabled?: boolean;
  testID?: string;
}

/**
 * Reusable upgrade/token-purchase prompt banner (Task 23; extended by
 * Task 42). With no `onCtaPress`, the CTA is a non-functional placeholder —
 * tapping it swaps the button for a "Coming soon" message (the original
 * Task 21 pattern). With `onCtaPress` (e.g. the AI chat screen's simulated
 * credit-pack sheet, Task 42), the handler runs instead. Styled after the
 * inline "free-tier limit reached" banner
 * `mobile/app/(tabs)/kundlis/new.tsx` introduced in Task 22.
 */
export function UpgradePrompt({
  title,
  message,
  ctaLabel = "Buy tokens",
  onCtaPress,
  disabled = false,
  testID,
}: UpgradePromptProps) {
  const [tapped, setTapped] = useState(false);

  return (
    <View style={styles.banner} testID={testID}>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.message}>{message}</Text>
      {tapped ? (
        <Text style={styles.comingSoon}>Coming soon</Text>
      ) : (
        <TouchableOpacity
          style={[styles.button, disabled && styles.buttonDisabled]}
          onPress={() => {
            if (disabled) return;
            if (onCtaPress) {
              onCtaPress();
            } else {
              setTapped(true);
            }
          }}
          disabled={disabled}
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
  buttonDisabled: { opacity: 0.5 },
  comingSoon: { fontSize: 13, fontWeight: "600", opacity: 0.7, marginTop: 4 },
});
