import { StyleSheet, Text } from "react-native";

import { Button, ScreenBackground } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { fonts, useTheme } from "@/lib/theme";

/**
 * Google Sign-In screen (Task 22). See `mobile/lib/auth.tsx`'s doc comment
 * for the full native-sign-in → `/api/auth/mobile-token` exchange flow this
 * button kicks off via `signIn()`.
 */
export default function SignInScreen() {
  const { signIn, signingIn, error } = useAuth();
  const { theme } = useTheme();
  const c = theme.colors;

  return (
    <ScreenBackground style={styles.container}>
      <Text style={[styles.title, { color: c.foreground, fontFamily: fonts.serif }]}>CoffeeWithAstro</Text>
      <Text style={[styles.subtitle, { color: c.foreground }]}>
        Sign in to manage your kundlis and view your birth chart.
      </Text>

      <Button
        onPress={signIn}
        isLoading={signingIn}
        style={styles.button}
        textStyle={styles.buttonText}
        testID="google-signin-button"
      >
        {signingIn ? "Signing in…" : "Sign in with Google"}
      </Button>

      {error && <Text style={[styles.error, { color: c.danger }]}>{error}</Text>}
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 16,
  },
  title: {
    fontSize: 28,
    fontWeight: "700",
  },
  subtitle: {
    fontSize: 14,
    textAlign: "center",
    opacity: 0.7,
  },
  button: {
    paddingVertical: 12,
    paddingHorizontal: 24,
    marginTop: 16,
  },
  buttonText: {
    fontWeight: "600",
    fontSize: 16,
  },
  error: {
    fontSize: 13,
    textAlign: "center",
  },
});
