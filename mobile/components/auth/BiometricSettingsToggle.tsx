import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Switch, Text, View } from "react-native";

import { useAuth } from "@/lib/auth";
import { useTheme } from "@/lib/theme";

/**
 * Biometric unlock settings toggle (Task 45) — rendered on the kundli-list
 * screen next to the theme switcher (Task 39's app-wide controls live
 * there), so enable is always user-initiated from a signed-in session.
 *
 *   - OFF → ON: `enableBiometricUnlock()` — verifies hardware + enrollment,
 *     confirms with a live biometric prompt, then runs a fresh interactive
 *     Google sign-in whose mobile-token exchange persists the long-lived
 *     refresh token in secure storage (`mobile/lib/biometrics.ts`).
 *   - ON → OFF: `disableBiometricUnlock()` — deletes ALL stored biometric
 *     material (refresh token + flag). The running session is untouched.
 *
 * Devices without biometric hardware/enrollment render nothing (the feature
 * is simply unavailable there; the sign-in flow is the only path, matching
 * the fallback acceptance criterion).
 */
export function BiometricSettingsToggle() {
  const { biometricEnabled, enableBiometricUnlock, disableBiometricUnlock } = useAuth();
  const { theme } = useTheme();
  const [supported, setSupported] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const styles = getStyles(theme.colors);

  // Capability detection (`expo-local-authentication`) — the toggle only
  // renders when the device actually has biometric hardware and an enrolled
  // biometric. Unenrolled devices fall back to the normal sign-in flow by
  // never offering the feature.
  useEffect(() => {
    (async () => {
      try {
        const LocalAuthentication = await import("expo-local-authentication");
        const ok =
          (await LocalAuthentication.hasHardwareAsync()) &&
          (await LocalAuthentication.isEnrolledAsync());
        setSupported(ok);
      } catch {
        setSupported(false);
      }
    })();
  }, []);

  const onToggle = useCallback(
    async (next: boolean) => {
      setBusy(true);
      setMessage(null);
      try {
        if (next) {
          const ok = await enableBiometricUnlock();
          if (!ok) {
            setMessage("Couldn't enable biometric unlock. Check that biometrics are enrolled and try again.");
          }
        } else {
          await disableBiometricUnlock();
        }
      } finally {
        setBusy(false);
      }
    },
    [enableBiometricUnlock, disableBiometricUnlock],
  );

  if (supported === null) {
    return <ActivityIndicator />;
  }
  if (!supported) {
    return null;
  }

  return (
    <View style={styles.row}>
      <View style={styles.textBlock}>
        <Text style={[styles.label, { color: theme.colors.foreground }]}>Biometric unlock</Text>
        <Text style={[styles.hint, { color: theme.colors.foreground }]}>
          Sign in with Face ID or fingerprint instead of Google on next launch.
        </Text>
      </View>
      <Switch
        value={biometricEnabled}
        onValueChange={onToggle}
        disabled={busy}
        testID="biometric-toggle"
      />
      {busy && <ActivityIndicator style={styles.spinner} />}
      {message && <Text style={[styles.message, { color: theme.colors.danger }]}>{message}</Text>}
    </View>
  );
}

type ThemeColors = ReturnType<typeof useTheme>["theme"]["colors"];

const getStyles = (_c: ThemeColors) =>
  StyleSheet.create({
    row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8 },
    textBlock: { flex: 1 },
    label: { fontSize: 15, fontWeight: "600" },
    hint: { fontSize: 12, opacity: 0.7, marginTop: 2 },
    message: { fontSize: 12, marginTop: 4 },
    spinner: { marginLeft: 4 },
  });
