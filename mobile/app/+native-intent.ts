/**
 * Google sign-in returns to the app via `<package>:/oauthredirect?...`.
 * expo-auth-session consumes that link itself; if the router also treats it
 * as a navigation it finds no `/oauthredirect` screen and shows "Unmatched
 * Route". Returning null leaves the app on its current screen.
 */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string | null {
  if (path.includes("oauthredirect")) {
    return null;
  }
  return path;
}
