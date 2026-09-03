import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { useAuth } from "@/lib/auth";
import { useTheme } from "@/lib/theme";

/**
 * Biometric unlock gate (Task 45) — the app-launch guard rendered by
 * `RootNavigator` while `useAuth().biometricGateActive` is set, i.e. when
 * launch-time restore found biometric unlock enabled with refresh material
 * in secure storage but no usable access token.
 *
 * This screen is rendered *instead of* any authenticated route — `(tabs)`
 * is unreachable until the gate resolves, so no screen ever renders with a
 * dead token behind an unlocked-just-by-launching app.
 *
 * Flow:
 *   - On mount, `unlockWithBiometrics()` is called automatically (Task 45
 *     fix iteration 1: the AC says the app *presents* the biometric prompt
 *     before any authenticated screen — the native prompt now runs without
 *     requiring a tap; `unlockWithBiometrics` invokes it via
 *     `expo-local-authentication`). On success the stored refresh token is
 *     exchanged for a fresh access token (`POST /api/auth/mobile-refresh`).
 *     A cancelled/failed prompt keeps the gate up — the "Unlock" tap
 *     re-prompts, so the user can retry without relaunching.
 *   - "Use Google sign-in instead" → `disableBiometricUnlock()` (the
 *     explicit fallback — a failed biometric attempt means we can't trust
 *     this path on this device, so it is revoked) followed by `signIn()`,
 *     dropping the user into the normal Google flow. Nothing dangles:
 *     `unlockWithBiometrics`/`disableBiometricUnlock` already cleared all
 *     secure material on their failure paths.
 *
 * Task 45's acceptance criteria covered here:
 *   - prompt-before-any-authenticated-screen: `RootNavigator` gates on
 *     `biometricGateActive` before `(tabs)`.
 *   - failing biometric auth falls back to normal sign-in without crashing
 *     or dangling session state: the "Use Google sign-in" path + the
 *     `unlockWithBiometrics` failure cleanup in `lib/auth.tsx`.
 */
export function BiometricUnlockGate() {
  const { user, unlockWithBiometrics, disableBiometricUnlock, signIn } = useAuth();
  const { theme } = useTheme();
  const [unlocking, setUnlocking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Guards the auto-prompt effect against React Strict Mode double-mounts
  // (and fast re-renders) so the native biometric prompt fires exactly once
  // per gate mount.
  const autoPromptedRef = useRef(false);

  const styles = getStyles(theme.colors);

  const handleUnlock = useCallback(async () => {
    setUnlocking(true);
    setError(null);
    try {
      const success = await unlockWithBiometrics();
      if (!success) {
        // Refresh material was invalid/revoked and already cleared by
        // `unlockWithBiometrics` — fall back to the normal sign-in flow.
        setError("Biometric unlock failed. Please sign in again.");
      }
    } finally {
      setUnlocking(false);
    }
  }, [unlockWithBiometrics]);

  // Task 45 fix iteration 1 (review finding 4): auto-present the biometric
  // prompt on mount so the app "presents the biometric prompt before any
  // authenticated screen" per the AC wording. Only auto-prompt once per
  // mount — afterwards, the visible tap button serves as retry.
  useEffect(() => {
    if (autoPromptedRef.current) return;
    autoPromptedRef.current = true;
    void handleUnlock();
  }, [handleUnlock]);

  const handleFallbackSignIn = useCallback(async () => {
    // Revoke biometric material before dropping to the OAuth flow — a
    // failed-unlock device shouldn't keep presenting the gate on relaunch.
    await disableBiometricUnlock();
    await signIn();
  }, [disableBiometricUnlock, signIn]);

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <Text style={styles.title}>CoffeeWithAstro</Text>
      <Text style={styles.subtitle}>
        {user?.email
          ? `Welcome back, ${user.email}. Unlock with your biometrics to continue.`
          : "Unlock with your biometrics to continue."}
      </Text>

      <TouchableOpacity
        style={[styles.primaryButton, { backgroundColor: theme.colors.primary }]}
        onPress={handleUnlock}
        disabled={unlocking}
        testID="biometric-unlock-button"
      >
        {unlocking ? (
          <ActivityIndicator color={theme.colors.primaryForeground} />
        ) : (
          <Text style={[styles.primaryButtonText, { color: theme.colors.primaryForeground }]}>
            Unlock with biometrics
          </Text>
        )}
      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.secondaryButton, { borderColor: theme.colors.border }]}
        onPress={handleFallbackSignIn}
        disabled={unlocking}
        testID="biometric-fallback-signin-button"
      >
        <Text style={[styles.secondaryButtonText, { color: theme.colors.foreground }]}>
          Use Google sign-in instead
        </Text>
      </TouchableOpacity>

      {error && <Text style={[styles.error, { color: theme.colors.danger }]}>{error}</Text>}
    </View>
  );
}

type ThemeColors = ReturnType<typeof useTheme>["theme"]["colors"];

const getStyles = (c: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 16 },
    title: { fontSize: 28, fontWeight: "700", color: c.foreground },
    subtitle: { fontSize: 14, textAlign: "center", color: c.foreground, opacity: 0.7 },
    primaryButton: { paddingVertical: 12, paddingHorizontal: 24, borderRadius: 8, marginTop: 16 },
    primaryButtonText: { fontWeight: "600", fontSize: 16 },
    secondaryButton: {
      paddingVertical: 12,
      paddingHorizontal: 24,
      borderRadius: 8,
      borderWidth: StyleSheet.hairlineWidth,
    },
    secondaryButtonText: { fontWeight: "500", fontSize: 14 },
    error: { fontSize: 13, textAlign: "center" },
  });
