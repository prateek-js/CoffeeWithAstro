import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { ActivityIndicator, View } from "react-native";

import { AuthProvider, useAuth } from "@/lib/auth";
import { ThemeProvider, useTheme } from "@/lib/theme";

/**
 * Auth-gated root navigator (Task 22, themed in Task 39).
 *
 * `Stack.Protected`'s `guard` decides which top-level group is reachable:
 * signed-out users only ever see `(auth)`, signed-in users only `(tabs)` —
 * mirroring the web app's middleware-based route protection, but expressed
 * declaratively since Expo Router has no server middleware equivalent.
 *
 * Task 39 wraps the navigator in `ThemeProvider` (`mobile/lib/theme.ts`),
 * so every screen can consume the active theme via `useTheme()` and the
 * status bar follows the theme's light/dark scheme — all without a restart
 * (Task 39 acceptance criterion 1).
 */
function RootNavigator() {
  const { token, loading } = useAuth();

  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator />
      </View>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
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
    </Stack>
  );
}

function ThemedStatusBar() {
  const { theme } = useTheme();
  return <StatusBar style={theme.colorScheme === "dark" ? "light" : "dark"} />;
}

export default function RootLayout() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <ThemedStatusBar />
        <RootNavigator />
      </AuthProvider>
    </ThemeProvider>
  );
}
