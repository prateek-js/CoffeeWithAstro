/**
 * Biometric unlock store (Task 45).
 *
 * The mobile biometric feature has two kinds of device-persisted state, both
 * in `expo-secure-store` (device keychain/keystore — never AsyncStorage,
 * which is readable by backups/other processes with the same uid on some
 * Android configurations):
 *
 *   1. `REFRESH_TOKEN_KEY` — the long-lived refresh token minted by
 *      `POST /api/auth/mobile-token` when biometrics were enabled
 *      (`includeRefreshToken: true`). It is the ONLY long-lived credential
 *      the app ever holds; `POST /api/auth/mobile-refresh` exchanges it for
 *      a fresh 5-minute access token + a rotated refresh token. Its claim
 *      shape deliberately carries no `role`, so it is rejected by
 *      `backend/app/auth.py::get_current_user` and `resolveSession`'s bearer
 *      fallback — it is unusable as an access token and only accepted by the
 *      refresh route.
 *   2. `BIOMETRIC_ENABLED_KEY` — the "user asked for biometric unlock" flag,
 *      persisted separately from the token so the unlock gate
 *      (`components/auth/BiometricUnlockGate.tsx`) can distinguish "never
 *      enabled" from "enabled but the refresh token was cleared" (e.g. a
 *      401 on refresh → both must go).
 *
 * Deleting both entries is the disable path (acceptance criterion: "disabling
 * the toggle removes stored secure-session material") and is also invoked by
 * `signOut`/session-expiry so no refresh material outlives its session.
 */
import * as SecureStore from "expo-secure-store";

const REFRESH_TOKEN_KEY = "coffeewithastro.biometricRefreshToken";
const BIOMETRIC_ENABLED_KEY = "coffeewithastro.biometricEnabled";

export async function getBiometricRefreshToken(): Promise<string | null> {
  return await SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
}

export async function setBiometricRefreshToken(token: string): Promise<void> {
  await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, token);
}

export async function isBiometricEnabled(): Promise<boolean> {
  return (await SecureStore.getItemAsync(BIOMETRIC_ENABLED_KEY)) === "true";
}

export async function setBiometricEnabled(enabled: boolean): Promise<void> {
  if (enabled) {
    await SecureStore.setItemAsync(BIOMETRIC_ENABLED_KEY, "true");
  } else {
    await SecureStore.deleteItemAsync(BIOMETRIC_ENABLED_KEY);
  }
}

/**
 * Removes ALL stored biometric material (refresh token + the enabled flag).
 * Called by the settings toggle's disable path, `signOut`, and
 * session-expiry handling — a signed-out or expired session must never leave
 * a refresh token behind that a later launch could biometrically unlock.
 */
export async function clearBiometricMaterial(): Promise<void> {
  await Promise.all([
    SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY),
    SecureStore.deleteItemAsync(BIOMETRIC_ENABLED_KEY),
  ]);
}
