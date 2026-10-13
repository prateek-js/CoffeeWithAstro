import { Redirect } from "expo-router";

import { useAuth } from "@/lib/auth";

/**
 * Landing route for `/`. The route groups `(auth)` and `(tabs)` add no URL
 * segment and neither has an `index`, so without this a cold launch matched
 * nothing and Expo Router rendered its "Unmatched Route" screen.
 */
export default function Index() {
  const { token } = useAuth();
  return <Redirect href={token ? "/(tabs)/kundlis" : "/(auth)/signin"} />;
}
