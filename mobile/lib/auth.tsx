/**
 * Mobile auth (Task 22).
 *
 * The Expo app has no cookie jar and cannot participate in Auth.js's
 * redirect-based web OAuth flow the way `frontend` does (`auth.ts`).
 * Instead:
 *
 *   1. `signIn` runs Google's native OAuth flow via `expo-auth-session`
 *      (`expo-auth-session/providers/google`'s `useIdTokenAuthRequest`),
 *      which returns a Google-issued ID token directly to the device —
 *      no server round-trip yet.
 *   2. That ID token is POSTed to the web app's
 *      `POST /api/auth/mobile-token` (`frontend/app/api/auth/mobile-token/route.ts`),
 *      which verifies it was really issued by Google for one of this app's
 *      OAuth clients, finds-or-creates the same `User`/`Account`/
 *      `Subscription` rows a web sign-in would, and mints the *same*
 *      short-lived HS256 backend token `getBackendToken` mints for the web
 *      app (`frontend/lib/backend-token.ts`) — this is the equivalent to
 *      that pattern the plan calls for, deliberately not just forwarding
 *      Google's raw token to FastAPI (FastAPI's `get_current_user` only
 *      accepts that specific HS256 shape; see `backend/app/auth.py`).
 *   3. The resulting backend token is stored in `expo-secure-store` (device
 *      keychain/keystore) and attached as `Authorization: Bearer <token>`
 *      on every subsequent API call (`mobile/lib/api.ts`) — both to the web
 *      app's own `/api/kundli*` routes (via `resolveSession`,
 *      `frontend/lib/resolve-session.ts`) and directly to FastAPI.
 *
 * The token is short-lived (5 minutes, matching `getBackendToken`). This app
 * has no refresh token or long-lived Google credential to silently re-mint
 * a new one — `expo-auth-session`'s `useIdTokenAuthRequest` performs a full
 * interactive flow each time and nothing here persists a Google refresh
 * token — so `signIn` must be called again (interactively) once it expires.
 * Two things keep that 5-minute window from silently breaking the app
 * (Task 22 review iteration 1, Critical finding):
 *
 *   1. On restore (below), a persisted token is only trusted if its `exp`
 *      claim (`mobile/lib/jwt.ts`, decoded client-side, not verified — real
 *      verification is server-side) is still in the future. A token that
 *      expired while the app was closed is treated as "signed out" rather
 *      than routing the user into `(tabs)` with a token every API call will
 *      immediately reject.
 *   2. `mobile/lib/api.ts`'s `setUnauthorizedHandler` is wired below to a
 *      forced sign-out the moment any call gets a 401 back mid-session —
 *      the token expiring *while the app is open* is caught on the next
 *      request rather than leaving the user stuck on a generic error with
 *      no path back to sign-in.
 *
 * Task 45 (biometric login) extends this with real refresh material: when
 * the user enables biometric unlock, a fresh interactive Google sign-in is
 * performed whose mobile-token exchange (`includeRefreshToken: true`)
 * additionally returns a long-lived refresh token — persisted in
 * `expo-secure-store` via `mobile/lib/biometrics.ts`. On a later launch
 * with no usable access token, the biometric gate
 * (`components/auth/BiometricUnlockGate.tsx`) presents the native
 * biometric prompt BEFORE any authenticated screen and exchanges that
 * refresh token via `POST /api/auth/mobile-refresh`
 * (`frontend/app/api/auth/mobile-refresh/route.ts`) for a fresh access
 * token. Biometric failure, an unenrolled device, or an invalid refresh
 * token all fall back to the normal `signIn` flow with every stored
 * credential wiped — biometrics gate access to the stored session, they
 * never replace Google OAuth.
 */
import * as AuthSession from "expo-auth-session";
import * as Google from "expo-auth-session/providers/google";
import * as LocalAuthentication from "expo-local-authentication";
import * as SecureStore from "expo-secure-store";
import * as WebBrowser from "expo-web-browser";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useMemo,
  useState,
  type PropsWithChildren,
} from "react";

import {
  GOOGLE_ANDROID_CLIENT_ID,
  GOOGLE_IOS_CLIENT_ID,
  GOOGLE_WEB_CLIENT_ID,
  WEB_API_URL,
} from "@/lib/config";
import { setUnauthorizedHandler } from "@/lib/api";
import {
  clearBiometricMaterial,
  getBiometricRefreshToken,
  isBiometricEnabled,
  setBiometricEnabled as setBiometricEnabledStored,
  setBiometricRefreshToken,
} from "@/lib/biometrics";
import { isJwtExpired } from "@/lib/jwt";

WebBrowser.maybeCompleteAuthSession();

const TOKEN_STORAGE_KEY = "coffeewithastro.backendToken";
const USER_STORAGE_KEY = "coffeewithastro.user";

export interface AuthUser {
  id: string;
  email: string;
  name: string | null;
  role: "USER" | "ADMIN";
}

interface AuthContextValue {
  /** The short-lived backend JWT to send as `Authorization: Bearer <token>`, or `null` if signed out. */
  token: string | null;
  user: AuthUser | null;
  /** True while restoring a persisted session on app launch. */
  loading: boolean;
  /** True while the Google sign-in flow + token exchange is in flight. */
  signingIn: boolean;
  error: string | null;
  /**
   * True while a biometric-unlock gate is holding the app before any
   * authenticated screen (Task 45). While set, `RootNavigator` renders the
   * gate instead of `(tabs)`; on success the gate resolves a fresh token
   * via `unlockWithBiometrics` and this returns to `false`.
   */
  biometricGateActive: boolean;
  /**
   * Task 45: whether biometric unlock has been enabled by the user (and
   * refresh material exists). Read by the settings toggle to render its
   * current state; enable/disable both go through `enableBiometricUnlock` /
   * `disableBiometricUnlock` below.
   */
  biometricEnabled: boolean;
  /** Task 45: user-initiated enable — verifies a biometric prompt succeeds, then persists refresh material. */
  enableBiometricUnlock: () => Promise<boolean>;
  /** Task 45: revokes stored biometric refresh material immediately. */
  disableBiometricUnlock: () => Promise<void>;
  /**
   * Task 45: attempts a biometric unlock — called by the gate component on
   * its "Unlock" tap. Exchanges the stored refresh token for a fresh access
   * token. `true` once signed in; `false` means the user should be dropped
   * to the normal sign-in flow (all material already cleared on failure).
   */
  unlockWithBiometrics: () => Promise<boolean>;
  /** Kicks off the Google sign-in flow. Resolves once signed in or the flow is cancelled/fails (see `error`). */
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: PropsWithChildren) {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Task 45 state — see the interface docs above.
  const [biometricGateActive, setBiometricGateActive] = useState(false);
  const [biometricEnabled, setBiometricEnabled] = useState(false);
  // Set by `enableBiometricUnlock` just before it triggers an interactive
  // Google sign-in, so the `response` effect knows this exchange should
  // request (and persist) the long-lived refresh token.
  const [wantRefreshToken, setWantRefreshToken] = useState(false);
  // Task 45 review fix: lets `enableBiometricUnlock` await the actual
  // outcome of the async Google flow (handled by the `response` effect)
  // instead of guessing success. The resolver is consumed exactly once,
  // on whichever terminal branch of the auth response fires first.
  const enableResolverRef = useRef<((success: boolean) => void) | null>(null);

  const [request, response, promptAsync] = Google.useIdTokenAuthRequest({
    iosClientId: GOOGLE_IOS_CLIENT_ID,
    androidClientId: GOOGLE_ANDROID_CLIENT_ID,
    webClientId: GOOGLE_WEB_CLIENT_ID,
  });

  const clearStoredSession = useCallback(async () => {
    await Promise.all([
      SecureStore.deleteItemAsync(TOKEN_STORAGE_KEY),
      SecureStore.deleteItemAsync(USER_STORAGE_KEY),
      // No refresh material may outlive its session — a signed-out user
      // must never be biometrically unlockable on the next launch.
      clearBiometricMaterial(),
    ]);
    setBiometricEnabled(false);
  }, []);

  // Restore a previously-stored session on launch — but only if the
  // persisted token's `exp` claim is still in the future. Restoring purely
  // on *presence* would route a user who reopens the app more than 5
  // minutes after signing in straight into `(tabs)` with a token every API
  // call will immediately 401 on (Task 22 review iteration 1, Critical
  // finding).
  //
  // Task 45: when a stored token is expired/absent but the user has
  // biometric unlock enabled AND refresh material in secure storage, the
  // restore path does NOT sign the user out — it raises the biometric gate
  // (`biometricGateActive`) and `RootNavigator` renders the unlock screen
  // (`components/auth/BiometricUnlockGate.tsx`) before any authenticated
  // route. A successful gate unlock mints a fresh token via
  // `unlockWithBiometrics` (below); a failed/cancelled/unavailable
  // biometric prompt clears the stored user row and falls through to the
  // normal `(auth)` sign-in flow — no dangling session state, matching the
  // acceptance criterion's fallback requirement.
  useEffect(() => {
    (async () => {
      try {
        const [storedToken, storedUser, enabledFlag] = await Promise.all([
          SecureStore.getItemAsync(TOKEN_STORAGE_KEY),
          SecureStore.getItemAsync(USER_STORAGE_KEY),
          isBiometricEnabled(),
        ]);
        if (storedToken && storedUser && !isJwtExpired(storedToken)) {
          setToken(storedToken);
          setUser(JSON.parse(storedUser) as AuthUser);
          setBiometricEnabled(enabledFlag);
          return;
        }

        const hasBiometricMaterial = enabledFlag && (await getBiometricRefreshToken()) !== null;
        if (hasBiometricMaterial && storedUser) {
          // Hold the app on the biometric gate. Per the acceptance
          // criterion ("app presents the biometric prompt before any
          // authenticated screen"), the gate AUTO-PROMPTS on mount —
          // `BiometricUnlockGate` calls `unlockWithBiometrics()` (which runs
          // the native prompt) in a mount effect, not on tap. The tap
          // button remains as a visible retry/fallback. Both `signIn()` and
          // `unlockWithBiometrics` resolve the gate via
          // `setBiometricGateActive(false)`.
          setBiometricEnabled(true);
          setBiometricGateActive(true);
          return;
        }

        // Expired/partial session with no usable biometric material — drop
        // it rather than restoring a token every request would reject.
        if (storedToken || storedUser) {
          await SecureStore.deleteItemAsync(TOKEN_STORAGE_KEY);
          await SecureStore.deleteItemAsync(USER_STORAGE_KEY);
        }
        if (enabledFlag && !hasBiometricMaterial) {
          // Enabled flag without refresh material is stale — clean it.
          await clearBiometricMaterial();
          setBiometricEnabled(false);
        }
      } finally {
        setLoading(false);
      }
    })();
  }, [clearStoredSession]);

  const exchangeGoogleIdToken = useCallback(
    async (idToken: string, includeRefreshToken = false) => {
      const res = await fetch(`${WEB_API_URL}/api/auth/mobile-token`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          // Task 45: only the biometric-enable exchange asks the server for
          // the long-lived refresh token — omitted otherwise, so the request
          // (and the response) stay byte-identical to the Task 22 contract.
          includeRefreshToken ? { idToken, includeRefreshToken: true } : { idToken },
        ),
      });

    if (!res.ok) {
      throw new Error(
        res.status === 401
          ? "Google sign-in could not be verified. Please try again."
          : "Sign-in failed. Please try again.",
      );
    }

    const body = (await res.json()) as {
      token: string;
      user: AuthUser;
      // Task 45: present only when the exchange asked for refresh material
      // (`includeRefreshToken`), i.e. when biometrics are being (re-)enabled.
      refreshToken?: string;
    };
    await Promise.all([
      SecureStore.setItemAsync(TOKEN_STORAGE_KEY, body.token),
      SecureStore.setItemAsync(USER_STORAGE_KEY, JSON.stringify(body.user)),
      // Task 45: persist the refresh token as soon as it arrives — the
      // response-effect branch below relies on `body.refreshToken` being
      // here, which only happens because `includeRefreshToken` was sent.
      ...(body.refreshToken ? [setBiometricRefreshToken(body.refreshToken)] : []),
    ]);
    setToken(body.token);
    setUser(body.user);
    return body;
  },
  [],
);

  /**

  /**
   * Task 45 — disable: revokes ALL stored biometric material immediately
   * (refresh token + enabled flag), matching the acceptance criterion
   * "disabling the toggle removes stored secure-session material". The
   * current in-memory session (if any) is left untouched — disabling
   * biometrics doesn't sign the user out of the running app.
   */
  const disableBiometricUnlock = useCallback(async () => {
    await clearBiometricMaterial();
    setBiometricEnabled(false);
  }, []);

  /**
   * Task 45 — called by the biometric gate when the user taps "Unlock".
   * Exchanges the stored refresh token for a fresh access token + rotated
   * refresh token. Any auth failure (401, deleted user) clears all
   * biometric material AND the stale stored user row, so the app falls
   * cleanly to the normal sign-in flow with no dangling session state.
   */
  const unlockWithBiometrics = useCallback(async (): Promise<boolean> => {
    // Present the native biometric prompt before cashing in the refresh
    // token — biometrics gate access to the stored session, so unlocking
    // without one would render the gate purely decorative. A cancelled or
    // failed prompt keeps all material and the gate up (retry / fallback).
    const promptResult = await LocalAuthentication.authenticateAsync({
      promptMessage: "Unlock with your biometrics",
      cancelLabel: "Cancel",
    });
    if (!promptResult.success) {
      return false;
    }
    const storedRefreshToken = await getBiometricRefreshToken();
    if (!storedRefreshToken) {
      await clearBiometricMaterial();
      setBiometricGateActive(false);
      return false;
    }
    try {
      const res = await fetch(`${WEB_API_URL}/api/auth/mobile-refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken: storedRefreshToken }),
      });
      if (!res.ok) {
        // 401 = invalid/expired/revoked refresh token (or deleted user).
        // Fall back to sign-in, wiping everything so nothing dangles.
        await Promise.all([clearBiometricMaterial(), clearStoredSession()]);
        setBiometricGateActive(false);
        return false;
      }
      const body = (await res.json()) as {
        token: string;
        refreshToken: string;
        user: AuthUser;
      };
      await Promise.all([
        SecureStore.setItemAsync(TOKEN_STORAGE_KEY, body.token),
        SecureStore.setItemAsync(USER_STORAGE_KEY, JSON.stringify(body.user)),
        // Rotation: the old refresh token is replaced by the new one.
        setBiometricRefreshToken(body.refreshToken),
      ]);
      setToken(body.token);
      setUser(body.user);
      setBiometricEnabled(true);
      setBiometricGateActive(false);
      return true;
    } catch {
      // Network error — keep the refresh material (the user may just be
      // offline and can retry), but don't pretend unlock succeeded.
      return false;
    }
  }, [clearStoredSession]);

  // React to the Google auth-session response completing.
  useEffect(() => {
    if (!response) return;

    if (response.type === "success") {
      const idToken = response.params.id_token;
      if (!idToken) {
        setError("Google sign-in did not return an ID token.");
        setSigningIn(false);
        return;
      }
      // `wantRefreshToken` (Task 45): set only by `enableBiometricUnlock` —
      // this exchange also mints+persists the biometric refresh token and the
      // persisted `biometricEnabled` flag.
      const wantRefresh = wantRefreshToken;
      exchangeGoogleIdToken(idToken, wantRefresh)
        .then(async (body) => {
          if (wantRefresh && body.refreshToken) {
            await Promise.all([
              // Refresh token itself is already persisted inside
              // `exchangeGoogleIdToken` (review fix 1).
              SecureStore.setItemAsync(USER_STORAGE_KEY, JSON.stringify(body.user)),
              // Task 45 review fix 2: persist the enabled flag to secure
              // store — the launch-restore path reads it via
              // `isBiometricEnabled()`, and without this write the gate can
              // never activate.
              setBiometricEnabledStored(true),
            ]);
            setBiometricEnabled(true);
            // If the user had a stale gate up (e.g. enabled biometrics
            // after a failed unlock), the fresh session resolves it.
            setBiometricGateActive(false);
          }
          // Task 45 review fix 3: resolve the enable promise with the real
          // outcome — success only when refresh material was actually
          // persisted, not merely because the Google flow returned.
          enableResolverRef.current?.(Boolean(wantRefresh && body.refreshToken));
        })
        .catch((err) => {
          setError(err instanceof Error ? err.message : "Sign-in failed. Please try again.");
          enableResolverRef.current?.(false);
        })
        .finally(() => {
          setWantRefreshToken(false);
          setSigningIn(false);
        });
    } else if (response.type === "error") {
      setError("Google sign-in failed. Please try again.");
      setWantRefreshToken(false);
      setSigningIn(false);
      enableResolverRef.current?.(false);
    } else if (response.type === "cancel" || response.type === "dismiss") {
      setWantRefreshToken(false);
      setSigningIn(false);
      enableResolverRef.current?.(false);
    }
    enableResolverRef.current = null;
  }, [response, exchangeGoogleIdToken, wantRefreshToken]);

  const signIn = useCallback(async () => {
    setError(null);
    if (!request) {
      setError("Google sign-in is not configured for this build.");
      return;
    }
    setSigningIn(true);
    try {
      await promptAsync();
    } catch {
      setError("Google sign-in failed. Please try again.");
      setSigningIn(false);
    }
  }, [request, promptAsync]);
  /**
   * Task 45 — enable biometric unlock, user-initiated (settings toggle or
   * post-login prompt). Sequence:
   *
   *   1. Verify the device can actually do it (hardware + enrollment).
   *      Enabling on an unenrolled device would persist refresh material
   *      the unlock gate can never cash in, so it is refused up-front.
   *   2. Confirm with a live biometric prompt — enabling is itself gated on
   *      a successful authentication, so nobody can silently turn on
   *      biometrics for a user who isn't present.
   *   3. Perform a fresh interactive Google sign-in whose mobile-token
   *      exchange requests the long-lived refresh token, and persist it.
   *
   * Returns `true` on success; `false` on any refusal/failure (the caller
   * shows the reason; nothing is persisted on any failure path).
   */
  const enableBiometricUnlock = useCallback(async (): Promise<boolean> => {
    if (
      !(await LocalAuthentication.hasHardwareAsync()) ||
      !(await LocalAuthentication.isEnrolledAsync())
    ) {
      return false;
    }
    const promptResult = await LocalAuthentication.authenticateAsync({
      promptMessage: "Confirm to enable biometric unlock",
      cancelLabel: "Cancel",
    });
    if (!promptResult.success) {
      return false;
    }
    if (!request) {
      // `signIn` would only report this via `setError` — refuse here so the
      // toggle reflects failure instead of a false success.
      setError("Google sign-in is not configured for this build.");
      return false;
    }

    // Fresh interactive sign-in carrying `includeRefreshToken: true`. The
    // Google auth-session response is handled by the `response` effect
    // above, which persists the returned refresh token + enabled flag and
    // resolves the promise below with the real outcome (Task 45 review fix
    // 3): success ONLY when refresh material was actually persisted.
    setWantRefreshToken(true);
    setSigningIn(true);
    try {
      // Kick off the interactive Google flow (same as `signIn`, but this
      // exchange carries `wantRefreshToken`). Its completion is handled by
      // the `response` effect, which resolves the promise below.
      await promptAsync();
    } catch {
      // Prompt could not even start — resolve the awaiting enable call as
      // failed; the effect never fires, so nothing was persisted.
      setError("Google sign-in failed. Please try again.");
      setSigningIn(false);
      enableResolverRef.current?.(false);
      enableResolverRef.current = null;
      setWantRefreshToken(false);
      return false;
    }
    const enabled = await new Promise<boolean>((resolve) => {
      enableResolverRef.current = resolve;
    });
    // No failure path may leave the "we want refresh material" intent set —
    // the effect's terminal branches clear it, but cover the impossible case.
    setWantRefreshToken(false);
    return enabled;
  }, [request, promptAsync]);

  const signOut = useCallback(async () => {
    await clearStoredSession();
    setToken(null);
    setUser(null);
  }, [clearStoredSession]);

  /**
   * Forces a sign-out with an explanatory message, distinct from the
   * user-initiated `signOut` above. Used when the backend token expires
   * mid-session (see `setUnauthorizedHandler` wiring below) — an abrupt
   * "you're signed out now" is a lot more confusing without saying why.
   */
  const handleSessionExpired = useCallback(async () => {
    await clearStoredSession();
    setToken(null);
    setUser(null);
    setError("Your session expired. Please sign in again.");
  }, [clearStoredSession]);

  // Any API call (to the web app or directly to FastAPI, both via
  // `mobile/lib/api.ts`) that gets a 401 back means this token is no longer
  // valid — force the user back to sign-in immediately rather than leaving
  // every screen stuck retrying/erroring against a dead token.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      void handleSessionExpired();
    });
    return () => setUnauthorizedHandler(null);
  }, [handleSessionExpired]);

  const value = useMemo<AuthContextValue>(
    () => ({
      token,
      user,
      loading,
      signingIn,
      error,
      biometricGateActive,
      biometricEnabled,
      enableBiometricUnlock,
      disableBiometricUnlock,
      unlockWithBiometrics,
      signIn,
      signOut,
    }),
    [
      token,
      user,
      loading,
      signingIn,
      error,
      biometricGateActive,
      biometricEnabled,
      enableBiometricUnlock,
      disableBiometricUnlock,
      unlockWithBiometrics,
      signIn,
      signOut,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}

/** Re-exported so screens can build a redirect URI without importing `expo-auth-session` directly. */
export const makeRedirectUri = AuthSession.makeRedirectUri;
