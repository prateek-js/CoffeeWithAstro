"use client";

import { useSession } from "next-auth/react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import {
  FEATURE_FLAG_POLL_MS,
  anyPremiumFeature,
  FEATURE_KEYS,
  defaultFeatureModes,
  featureAccess,
  resolveFeatureModes,
  type FeatureAccess,
  type FeatureKey,
  type FeatureMode,
  type FeatureModes,
} from "@/lib/feature-flags";

/**
 * Runtime feature flags for the web app (TASK-039).
 *
 * Fetches `/api/feature-flags` on mount, every `FEATURE_FLAG_POLL_MS`, and
 * whenever the tab regains focus/visibility, so an admin change reaches an
 * open tab within about a minute without a reload. The user's tier
 * (`/api/subscription`) is only fetched when at least one flag is PREMIUM,
 * and is re-fetched on each refresh so an upgrade unlocks without a reload.
 *
 * Failure posture: if the flag fetch fails, flags fall back to their
 * registry defaults (previous good values are kept on later failures); if
 * the tier fetch fails the user is treated as non-premium (fail closed).
 *
 * Without a provider (e.g. an isolated component test) `useFeature` resolves
 * against the registry defaults.
 */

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
  const { status } = useSession();
  const [modes, setModes] = useState<FeatureModes | null>(null);
  const [isPremium, setIsPremium] = useState<boolean | null>(null);
  const [tierTick, setTierTick] = useState(0);

  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/feature-flags", { cache: "no-store" });
      if (!response.ok) throw new Error(`status ${response.status}`);
      const body = (await response.json()) as { flags?: unknown };
      setModes(resolveFeatureModes(body?.flags));
    } catch {
      setModes((previous) => previous ?? defaultFeatureModes());
    }
    setTierTick((tick) => tick + 1);
  }, []);

  useEffect(() => {
    void refresh();
    const interval = setInterval(() => void refresh(), FEATURE_FLAG_POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);

  const needsTier = anyPremiumFeature(modes);
  useEffect(() => {
    if (!needsTier || status !== "authenticated") return;

    let cancelled = false;
    (async () => {
      try {
        const response = await fetch("/api/subscription");
        const data = response.ok ? ((await response.json()) as { tier?: string }) : null;
        if (!cancelled) setIsPremium(data?.tier === "PREMIUM");
      } catch {
        if (!cancelled) setIsPremium(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [needsTier, status, tierTick]);

  // Signed out: known non-premium, so PREMIUM flags resolve to "locked".
  const resolvedPremium = status === "unauthenticated" ? false : isPremium;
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

/** Access for every flag at once, for components (nav, tab bars) that filter a whole list. */
export function useFeatureAccess(): Record<FeatureKey, FeatureAccess> {
  const { modes, isPremium } = useContext(FeatureFlagsContext);
  const access = {} as Record<FeatureKey, FeatureAccess>;
  for (const key of FEATURE_KEYS) access[key] = featureAccess(key, modes, isPremium);
  return access;
}
