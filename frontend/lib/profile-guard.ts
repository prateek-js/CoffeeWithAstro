/**
 * Server-side profile gate for dashboard pages (TASK-055).
 *
 * Every dashboard page already guards auth itself (auth() + redirect).
 * This helper layers the profile decision on top: it resolves the caller's
 * `User.profileType`, and when the caller's profile may not open the
 * current pathname (`profileCanAccessPathname`, lib/user-profile.ts) it
 * redirects to their home surface instead of rendering. Pages on the
 * "both" audience pass through untouched, so adding the gate to a page is
 * a mechanical, no-op-until-reclassified change.
 *
 * Deliberately NOT middleware: the repo has no middleware.ts file (the
 * Vercel deployment lost two deploys to Next 15.5 edge middleware — see
 * next.config.ts's comment), and every mutating route self-guards by
 * convention (docs/ui-features-web.md's invariants). The gate follows the
 * same established idiom: an explicit await in each page's existing guard
 * block, right after the auth redirect.
 *
 * The profile is read from the database, not the session JWT: Auth.js's
 * jwt callback only re-reads the user row at sign-in, so a live admin
 * profile flip (the whole point of the admin switcher) must not wait for
 * the user to sign out/in. One indexed single-row read per page render is
 * the same cost the pages' existing Prisma work already pays.
 */
import { cache } from "react";
import { redirect } from "next/navigation";

import { prisma } from "@/lib/prisma";
import {
  PROFILE_REDIRECT_HREF,
  defaultProfileFor,
  isDashboardPathname,
  profileCanAccessPathname,
  type UserProfile,
} from "@/lib/user-profile";

/**
 * Resolve the signed-in user's profile, falling back to the legacy
 * experience if the row is somehow gone (a session that outlived its
 * user): fail open to ASTROLOGER, exactly like defaultProfileFor.
 *
 * React `cache()` dedupes the read within one server render, so the
 * dashboard layout (which feeds ProfileProvider) and the page (which
 * enforces the gate) share a single query per navigation instead of
 * paying two.
 */
export const getProfileForSession = cache(async (userId: string): Promise<UserProfile> => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { profileType: true },
  });
  return defaultProfileFor(user?.profileType);
});

/**
 * Guard one dashboard page. Returns the resolved profile (pages that also
 * branch their own UI on it can reuse the value instead of re-querying);
 * redirects when the profile may not open `pathname`.
 *
 * Call it right after the page's existing auth redirect, with the pathname
 * the page is mounted at. Non-dashboard paths are passed through (the
 * registry is dashboard-scoped).
 */
export async function assertProfileAccess(
  userId: string,
  pathname: string,
): Promise<UserProfile> {
  const profile = await getProfileForSession(userId);
  if (isDashboardPathname(pathname) && !profileCanAccessPathname(profile, pathname)) {
    redirect(PROFILE_REDIRECT_HREF);
  }
  return profile;
}
