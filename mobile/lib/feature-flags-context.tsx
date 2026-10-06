/**
 * Runtime feature flags for the mobile app (TASK-039) - native counterpart of
 * web's `components/feature-flags/FeatureFlagsProvider.tsx`.
 *
 * Fetches the flags on mount, every `FEATURE_FLAG_POLL_MS`, and whenever the
 * app returns to the foreground, so an admin change reaches a running app
 * within about a minute. The user's tier is only fetched when a PREMIUM flag
 * exists, and re-fetched on each refresh so an upgrade unlocks without a
 * restart.
 *
 * Failure posture: flag fetch failure -> registry defaults (last good values
 * kept on later failures); tier fetch failure -> non-premium (fail closed).
 * Without a provider, `useFeature` resolves against the registry defaults.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { AppState } from "react-native";

import { getFeatureFlags, getSubscription } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import {
  FEATURE_FLAG_POLL_MS,
  FEATURE_KEYS,
  anyPremiumFeature,
  defaultFeatureModes,
  featureAccess,
  resolveFeatureModes,
  type FeatureAccess,
  type FeatureKey,
  type FeatureMode,
  type FeatureModes,
} from "@/lib/feature-flags";

interface FeatureFlagsContextValue {
  /** Null until the first fetch settles. */
  modes: FeatureModes | null;
  /** Null until known; only resolved when a PREMIUM flag exists. */
  isPremium: boolean | null;
  refresh: () => Promise<void>;
}

const FeatureFlagsContext = createContext<FeatureFlagsContextValue>({
  modes: defaultFeatureModes(),
  isPremium: null,
  refresh: async () => {},
});

export function FeatureFlagsProvider({ children }: { children: ReactNode }) {
  const { token } = useAuth();
  const [modes, setModes] = useState<FeatureModes | null>(null);
  const [isPremium, setIsPremium] = useState<boolean | null>(null);
  const [tierTick, setTierTick] = useState(0);

  const refresh = useCallback(async () => {
    try {
      const { flags } = await getFeatureFlags();
      setModes(resolveFeatureModes(flags));
    } catch {
      setModes((previous) => previous ?? defaultFeatureModes());
    }
    setTierTick((tick) => tick + 1);
  }, []);

  useEffect(() => {
    // Async IIFE (repo convention) so no setState runs synchronously in the effect body.
    (async () => {
      await refresh();
    })();
    const interval = setInterval(() => void refresh(), FEATURE_FLAG_POLL_MS);
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void refresh();
    });
    return () => {
      clearInterval(interval);
      subscription.remove();
    };
  }, [refresh]);

  const needsTier = anyPremiumFeature(modes);
  useEffect(() => {
    if (!needsTier || !token) return;

    let cancelled = false;
    (async () => {
      try {
        const subscription = await getSubscription(token);
        if (!cancelled) setIsPremium(subscription.tier === "PREMIUM");
      } catch {
        if (!cancelled) setIsPremium(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [needsTier, token, tierTick]);

  // Signed out (no token): known non-premium, so PREMIUM flags resolve to "locked".
  const resolvedPremium = token ? isPremium : false;
  const value = useMemo(
    () => ({ modes, isPremium: resolvedPremium, refresh }),
    [modes, resolvedPremium, refresh],
  );
  return <FeatureFlagsContext.Provider value={value}>{children}</FeatureFlagsContext.Provider>;
}

export function useFeature(key: FeatureKey): { access: FeatureAccess; mode: FeatureMode | null } {
  const { modes, isPremium } = useContext(FeatureFlagsContext);
  return {
    access: featureAccess(key, modes, isPremium),
    mode: modes ? modes[key] : null,
  };
}

/** Access for every flag at once, for components (tab bars, link lists) that filter a whole list. */
export function useFeatureAccess(): Record<FeatureKey, FeatureAccess> {
  const { modes, isPremium } = useContext(FeatureFlagsContext);
  const access = {} as Record<FeatureKey, FeatureAccess>;
  for (const key of FEATURE_KEYS) access[key] = featureAccess(key, modes, isPremium);
  return access;
}
