"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

import {
  LEGACY_PROFILE,
  isUserProfile,
  profileCanAccessPathnameWith,
  resolveAudienceOverrides,
  type ProfileAudience,
  type UserProfile,
} from "@/lib/user-profile";

/**
 * Client-side profile context (TASK-055 + the admin override follow-up).
 *
 * The dashboard layout resolves the profile (and the gate context) and
 * hands the profile down here; the page-audience overrides the admin sets
 * in /admin/users are fetched client-side from
 * `/api/admin/profile-pages`' public sibling (`/api/profile-pages`), polled
 * like the feature flags so a legend change reaches an open tab on its
 * next navigation. Client chrome — DashboardNav, the command palette —
 * filters its entries with the same override-aware decision the server
 * gate enforces, so no chrome entry leads to a page that would bounce.
 *
 * Like feature-flags' `useFeatureAccess`, a component rendered without the
 * provider (isolated component tests) resolves to the legacy ASTROLOGER
 * profile and no overrides, so pre-framework behavior is the fallback
 * everywhere.
 */

interface ProfileContextValue {
  /** Null while the server value has not reached the client yet. */
  profile: UserProfile | null;
  /** Admin page-audience overrides keyed by overrideKey (registry defaults otherwise). */
  overrides: Record<string, ProfileAudience>;
}

const ProfileContext = createContext<ProfileContextValue>({ profile: null, overrides: {} });

export function ProfileProvider({
  profile,
  children,
}: {
  /** The signed-in user's `User.profileType`, resolved server-side. */
  profile: UserProfile | null;
  children: ReactNode;
}) {
  const [overrides, setOverrides] = useState<Record<string, ProfileAudience>>({});

  // Poll the public page-audience endpoint (admin overrides + registry
  // defaults for unknown keys are validated server-side) like the feature
  // flags do, so a live legend edit reaches open tabs without a reload.
  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const response = await fetch("/api/profile-pages", { cache: "no-store" });
        if (!response.ok) return;
        const body = (await response.json()) as { overrides?: unknown };
        if (!cancelled && body?.overrides) {
          setOverrides(resolveAudienceOverrides(body.overrides));
        }
      } catch {
        // Keep the last-known-good (or empty) overrides on failure — the
        // server gate remains authoritative regardless.
      }
    }

    void load();
    const interval = setInterval(load, 60_000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);

  const value = profile && isUserProfile(profile) ? profile : null;
  return (
    <ProfileContext.Provider value={{ profile: value, overrides }}>
      {children}
    </ProfileContext.Provider>
  );
}

export function useProfile(): UserProfile {
  const { profile } = useContext(ProfileContext);
  return profile ?? LEGACY_PROFILE;
}

/** Current admin page-audience overrides (empty until the first poll lands). */
export function useProfileOverrides(): Record<string, ProfileAudience> {
  return useContext(ProfileContext).overrides;
}

/**
 * Client mirror of `profileCanAccessPathnameWith`, as a stable predicate.
 * Call the hook ONCE per component (it reads context), then test any
 * number of pathnames with the returned function — chrome filters its
 * tab/palette lists without calling hooks in a loop:
 *
 *   const canAccess = useProfileCanAccess();
 *   const tabs = tabs.filter((tab) => canAccess(tab.href));
 */
export function useProfileCanAccess(): (pathname: string) => boolean {
  const { profile, overrides } = useContext(ProfileContext);
  const resolved = profile && isUserProfile(profile) ? profile : LEGACY_PROFILE;
  return (pathname: string) => profileCanAccessPathnameWith(resolved, pathname, overrides);
}
