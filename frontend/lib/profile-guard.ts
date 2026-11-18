/**
 * Server-side profile gate for dashboard pages (TASK-055 + the admin
 * override follow-up).
 *
 * Every dashboard page already guards auth itself (auth() + redirect).
 * This helper layers the profile decision on top: it resolves the caller's
 * `User.profileType` and the admin's page-audience overrides, and when the
 * caller's profile may not open the current pathname
 * (`profileCanAccessPathnameWith`, lib/user-profile.ts) it redirects to
 * their home surface instead of rendering. Pages whose resolved audience
 * is "both" pass through untouched, so adding the gate to a page is a
 * mechanical, no-op-until-reclassified change.
 *
 * The audience overrides come from the `profile_page_overrides` table
 * (admin-editable in /admin/users' legend, mirroring the feature-flags
 * pattern: registry defaults + DB overrides). They are loaded by the same
 * cached resolver as the profile, so layout + page share one Prisma round
 * trip per render.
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
import { loadAudienceOverrides } from "@/lib/profile-overrides-server";
import {
  PROFILE_REDIRECT_HREF,
  defaultProfileFor,
  isDashboardPathname,
  profileCanAccessPathnameWith,
  type ProfileAudience,
  type UserProfile,
} from "@/lib/user-profile";

export interface ProfileGateContext {
  profile: UserProfile;
  /** Admin page-audience overrides keyed by overrideKey (possibly empty). */
  overrides: Record<string, ProfileAudience>;
}

/**
 * Resolve the signed-in user's profile plus the current page-audience
 * overrides in one cached call, so the dashboard layout (which feeds
 * ProfileProvider) and the page (which enforces the gate) share a single
 * pair of queries per navigation instead of paying them twice.
 */
export const getProfileGateContext = cache(
  async (userId: string): Promise<ProfileGateContext> => {
    const [user, overrides] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: { profileType: true },
      }),
      loadAudienceOverrides(),
    ]);
    return {
      profile: defaultProfileFor(user?.profileType),
      overrides,
    };
  },
);

/**
 * Backward-compatible single-value resolver (the layout still uses this
 * shape); shares the cached context so it costs no extra query.
 */
export async function getProfileForSession(userId: string): Promise<UserProfile> {
  return (await getProfileGateContext(userId)).profile;
}

/**
 * Guard one dashboard page. Returns the resolved gate context (pages that
 * also branch their own UI on it can reuse the values instead of
 * re-querying); redirects when the profile may not open `pathname`.
 *
 * Call it right after the page's existing auth redirect, with the pathname
 * the page is mounted at. Non-dashboard paths are passed through (the
 * registry is dashboard-scoped).
 */
export async function assertProfileAccess(
  userId: string,
  pathname: string,
): Promise<ProfileGateContext> {
  const { profile, overrides } = await getProfileGateContext(userId);
  if (
    isDashboardPathname(pathname) &&
    !profileCanAccessPathnameWith(profile, pathname, overrides)
  ) {
    redirect(PROFILE_REDIRECT_HREF);
  }
  return { profile, overrides };
}
