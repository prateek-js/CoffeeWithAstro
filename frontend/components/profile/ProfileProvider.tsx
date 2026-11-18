"use client";

import { createContext, useContext, type ReactNode } from "react";

import {
  LEGACY_PROFILE,
  isUserProfile,
  profileCanAccessPathname,
  type UserProfile,
} from "@/lib/user-profile";

/**
 * Client-side profile context (TASK-055).
 *
 * The dashboard layout resolves the profile server-side (profile-guard)
 * and hands the value down here so client chrome — DashboardNav, the
 * command palette, any future component — can filter what it shows
 * without another fetch. Like feature-flags' `useFeatureAccess`, a
 * component rendered without the provider (isolated component tests)
 * resolves to the legacy ASTROLOGER profile, so pre-framework behavior is
 * the fallback everywhere.
 */

interface ProfileContextValue {
  /** Null while the server value has not reached the client yet. */
  profile: UserProfile | null;
}

const ProfileContext = createContext<ProfileContextValue>({ profile: null });

export function ProfileProvider({
  profile,
  children,
}: {
  /** The signed-in user's `User.profileType`, resolved server-side. */
  profile: UserProfile | null;
  children: ReactNode;
}) {
  const value = profile && isUserProfile(profile) ? profile : null;
  return <ProfileContext.Provider value={{ profile: value }}>{children}</ProfileContext.Provider>;
}

export function useProfile(): UserProfile {
  const { profile } = useContext(ProfileContext);
  return profile ?? LEGACY_PROFILE;
}

/**
 * Client mirror of `profileCanAccessPathname`: may the current user's
 * profile open this pathname? Used by chrome to drop entries the profile
 * gate would only bounce (nav tabs, palette commands).
 */
export function useProfileCanAccess(pathname: string): boolean {
  return profileCanAccessPathname(useProfile(), pathname);
}
