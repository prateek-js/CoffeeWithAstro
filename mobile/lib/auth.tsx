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
 * The token is short-lived (5 minutes, matching `getBackendToken`) — it is
 * intentionally *not* refreshed automatically here, matching the web app's
 * behavior of minting a fresh token per proxied request. `signIn` must be
 * called again once it expires; call sites that get a 401 back from the API
 * (`mobile/lib/api.ts`) should route the user back to the sign-in screen.
 */
import * as AuthSession from "expo-auth-session";
import * as Google from "expo-auth-session/providers/google";
import * as SecureStore from "expo-secure-store";
import * as WebBrowser from "expo-web-browser";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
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

  const [request, response, promptAsync] = Google.useIdTokenAuthRequest({
    iosClientId: GOOGLE_IOS_CLIENT_ID,
    androidClientId: GOOGLE_ANDROID_CLIENT_ID,
    webClientId: GOOGLE_WEB_CLIENT_ID,
  });

  // Restore a previously-stored session on launch.
  useEffect(() => {
    (async () => {
      try {
        const [storedToken, storedUser] = await Promise.all([
          SecureStore.getItemAsync(TOKEN_STORAGE_KEY),
          SecureStore.getItemAsync(USER_STORAGE_KEY),
        ]);
        if (storedToken && storedUser) {
          setToken(storedToken);
          setUser(JSON.parse(storedUser) as AuthUser);
        }
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const exchangeGoogleIdToken = useCallback(async (idToken: string) => {
    const res = await fetch(`${WEB_API_URL}/api/auth/mobile-token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken }),
    });

    if (!res.ok) {
      throw new Error(
        res.status === 401
          ? "Google sign-in could not be verified. Please try again."
          : "Sign-in failed. Please try again.",
      );
    }

    const body = (await res.json()) as { token: string; user: AuthUser };
    await Promise.all([
      SecureStore.setItemAsync(TOKEN_STORAGE_KEY, body.token),
      SecureStore.setItemAsync(USER_STORAGE_KEY, JSON.stringify(body.user)),
    ]);
    setToken(body.token);
    setUser(body.user);
  }, []);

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
      exchangeGoogleIdToken(idToken)
        .catch((err) => {
          setError(err instanceof Error ? err.message : "Sign-in failed. Please try again.");
        })
        .finally(() => setSigningIn(false));
    } else if (response.type === "error") {
      setError("Google sign-in failed. Please try again.");
      setSigningIn(false);
    } else if (response.type === "cancel" || response.type === "dismiss") {
      setSigningIn(false);
    }
  }, [response, exchangeGoogleIdToken]);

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

  const signOut = useCallback(async () => {
    await Promise.all([
      SecureStore.deleteItemAsync(TOKEN_STORAGE_KEY),
      SecureStore.deleteItemAsync(USER_STORAGE_KEY),
    ]);
    setToken(null);
    setUser(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ token, user, loading, signingIn, error, signIn, signOut }),
    [token, user, loading, signingIn, error, signIn, signOut],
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
