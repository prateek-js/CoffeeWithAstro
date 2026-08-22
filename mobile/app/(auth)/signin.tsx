import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { useAuth } from "@/lib/auth";

/**
 * Google Sign-In screen (Task 22). See `mobile/lib/auth.tsx`'s doc comment
 * for the full native-sign-in → `/api/auth/mobile-token` exchange flow this
 * button kicks off via `signIn()`.
 */
export default function SignInScreen() {
  const { signIn, signingIn, error } = useAuth();

  return (
    <View style={styles.container}>
      <Text style={styles.title}>CoffeeWithAstro</Text>
      <Text style={styles.subtitle}>Sign in to manage your kundlis and view your birth chart.</Text>

      <TouchableOpacity
        style={styles.button}
        onPress={signIn}
        disabled={signingIn}
        testID="google-signin-button"
      >
        <Text style={styles.buttonText}>{signingIn ? "Signing in…" : "Sign in with Google"}</Text>
      </TouchableOpacity>

      {error && <Text style={styles.error}>{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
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
    backgroundColor: "#208AEF",
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 8,
    marginTop: 16,
  },
  buttonText: {
    color: "#fff",
    fontWeight: "600",
    fontSize: 16,
  },
  error: {
    color: "#dc2626",
    fontSize: 13,
    textAlign: "center",
  },
});
