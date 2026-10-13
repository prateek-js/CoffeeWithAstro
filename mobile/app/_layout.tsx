import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { View } from "react-native";

import { BiometricUnlockGate } from "@/components/auth/BiometricUnlockGate";
import { AnimatedSolarSystemSplash } from "@/components/chrome/AnimatedSolarSystemSplash";
import { AuthProvider, useAuth } from "@/lib/auth";
import { FeatureFlagsProvider } from "@/lib/feature-flags-context";
import { useNotifications } from "@/lib/notifications";
import { ThemeProvider, useTheme } from "@/lib/theme";

/**
 * Auth-gated root navigator (Task 22, themed in Task 39).
 *
 * `Stack.Protected`'s `guard` decides which top-level group is reachable:
 * signed-out users only ever see `(auth)`, signed-in users only `(tabs)` —
 * mirroring the web app's middleware-based route protection, but expressed
 * declaratively since Expo Router has no server middleware equivalent.
 *
 * Task 45 adds the biometric unlock gate in front of the whole stack: when
 * launch-time restore finds biometric material but no usable access token,
 * the gate renders until a biometric prompt (or the Google sign-in
 * fallback) resolves it.
 *
 * Task 39 wraps the navigator in `ThemeProvider` (`mobile/lib/theme.tsx`),
 * so every screen can consume the active theme via `useTheme()` and the
 * status bar follows the theme's light/dark scheme — all without a restart
 * (Task 39 acceptance criterion 1).
 */
function RootNavigator() {
  const { token, loading, biometricGateActive } = useAuth();

  if (loading) {
    return <AnimatedSolarSystemSplash />;
  }

  // Task 45: the biometric unlock gate renders *before* any authenticated
  // screen — while it's up, `(tabs)` is unreachable, so no screen ever
  // renders behind a launch that hasn't yet been biometrically confirmed.
  // The gate itself falls back to the normal `(auth)` flow on failure
  // (see `components/auth/BiometricUnlockGate.tsx`).
  if (biometricGateActive) {
    return <BiometricUnlockGate />;
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Protected guard={!token}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
      <Stack.Protected guard={!!token}>
        <Stack.Screen name="(tabs)" />
      </Stack.Protected>
      {/* Task 40: top-level chrome routes (non-tab, authenticated alongside
          the tabs group — the design-system reference and the Export
          Dossier modal's host entry live here, mirroring web's
          `app/design-system/page.tsx` placement). */}
      <Stack.Protected guard={!!token}>
        <Stack.Screen name="design-system" options={{ headerShown: true, title: "Design System" }} />
      </Stack.Protected>
      {/* TASK-010: Dream Interpreter — a Prasna reading needs no kundli, so
          it sits as a top-level authenticated route like design-system. */}
      <Stack.Protected guard={!!token}>
        <Stack.Screen name="dream" />
      </Stack.Protected>
      {/* TASK-029: Upgrade & Credits — reached from the TASK-028 status
          badge, top-level like dream/design-system since it isn't scoped
          to any kundli. */}
      <Stack.Protected guard={!!token}>
        <Stack.Screen name="upgrade" />
      </Stack.Protected>
    </Stack>
  );
}

function ThemedStatusBar() {
  const { theme } = useTheme();
  return <StatusBar style={theme.colorScheme === "dark" ? "light" : "dark"} />;
}

function NotificationBootstrap() {
  useNotifications();
  return null;
}

export default function RootLayout() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <FeatureFlagsProvider>
          <NotificationBootstrap />
          <ThemedStatusBar />
          <RootNavigator />
        </FeatureFlagsProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
