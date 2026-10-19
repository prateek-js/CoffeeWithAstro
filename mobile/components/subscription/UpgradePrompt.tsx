import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { Button, withAlpha } from "@/components/ui";
import { useTheme } from "@/lib/theme";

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
  const { theme } = useTheme();
  const c = theme.colors;

  return (
    <View
      style={[
        styles.banner,
        {
          backgroundColor: withAlpha(c.warning, 0.15),
          borderColor: withAlpha(c.warning, 0.3),
          borderRadius: theme.radii.md,
        },
      ]}
      testID={testID}
    >
      <Text style={[styles.title, { color: c.foreground }]}>{title}</Text>
      <Text style={[styles.message, { color: c.foreground }]}>{message}</Text>
      {tapped ? (
        <Text style={[styles.comingSoon, { color: c.foreground }]}>Coming soon</Text>
      ) : (
        <Button
          size="sm"
          style={styles.button}
          textStyle={styles.buttonText}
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
          {ctaLabel}
        </Button>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    borderWidth: 1,
    padding: 12,
    gap: 6,
    marginHorizontal: 16,
    marginTop: 12,
  },
  title: { fontWeight: "700", fontSize: 14 },
  message: { fontSize: 13, opacity: 0.85 },
  button: { alignSelf: "flex-start", paddingHorizontal: 12, paddingVertical: 6, marginTop: 4 },
  buttonText: { fontWeight: "600", fontSize: 13 },
  comingSoon: { fontSize: 13, fontWeight: "600", opacity: 0.7, marginTop: 4 },
});
