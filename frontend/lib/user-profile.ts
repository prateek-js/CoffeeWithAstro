/**
 * Per-user experience profiles (TASK-055).
 *
 * A user's `User.profileType` (Prisma enum, migration 0019) picks which
 * experience the dashboard renders:
 *
 *   - `ASTROLOGER` — the full practitioner UI: divisional charts, KP,
 *     dasha drill-downs, rules engine, the lot. Everything the app shipped
 *     before TASK-055; existing users (and the admin) stay here.
 *   - `GENERAL` — the plain-language experience: decoded, human astrology
 *     with no deep-chart jargon. New sign-ups start here.
 *
 * Profile is ORTHOGONAL to `Role` (USER/ADMIN): role is access control,
 * profile is presentation. An ADMIN with a GENERAL profile still passes
 * every role gate — they simply see the GENERAL screens on /dashboard.
 *
 * This module is the single source of truth for three things:
 *
 *   1. Which profile values exist (`USER_PROFILES`, mirrored by the Prisma
 *      `UserProfile` enum — the DB is authoritative, this list documents
 *      and types it).
 *   2. Which pages exist and which profile(s) each serves
 *      (`PROFILE_PAGES`, classified astrologer / general / both). The
 *      registry feeds both the server-side gate (`assertProfileAccess`)
 *      and the admin panel's live audience legend (`/admin/users`).
 *   3. Shared helpers (`defaultProfileFor`, `isUserProfile`) so sign-up,
 *      the admin API and the page gates never hand-write defaults or
 *      validation.
 *
 * The framework ships with the registry and gates in place. Astrology-
 * heavy surfaces are already classified `astrologer` (the gate redirects
 * GENERAL-profile users away from deep-chart URLs today); the rest are
 * `both` — the safe default for anything not listed — until the GENERAL
 * surfaces themselves are built (TASK-056+, tracked in docs/tasks.md).
 * Reclassifying a page is then a one-line registry edit.
 *
 * Pure and dependency-free (like lib/feature-flags.ts) so both server
 * routes and client components import it without pulling Prisma in.
 */

/**
 * The experience profiles, mirroring Prisma's `UserProfile` enum
 * (`frontend/prisma/schema.prisma`, migration 0019). Not derived from the
 * generated client: this module is imported by client components too, and
 * the whole point of the framework is that nothing else may invent its own
 * profile handling.
 */
export const USER_PROFILES = ["ASTROLOGER", "GENERAL"] as const;

export type UserProfile = (typeof USER_PROFILES)[number];

/**
 * What a fresh sign-up gets (Task: "when user joins lets mark the user as
 * general user"). Enforced in `auth.ts`'s createUser hook; the DB column's
 * server default remains ASTROLOGER so the additive migration never had to
 * backfill or touch existing rows.
 */
export const DEFAULT_SIGNUP_PROFILE: UserProfile = "GENERAL";

/**
 * The profile existing users implicitly had before profiles existed: the
 * full practitioner UI. The admin panel's switcher offers this as the
 * explicit way back.
 */
export const LEGACY_PROFILE: UserProfile = "ASTROLOGER";

export function isUserProfile(value: unknown): value is UserProfile {
  return typeof value === "string" && (USER_PROFILES as readonly string[]).includes(value);
}

/**
 * Profile of a row whose column predates the framework or a token that
 * somehow lost the claim — always falls back to the legacy experience
 * rather than guessing GENERAL.
 */
export function defaultProfileFor(value: unknown): UserProfile {
  return isUserProfile(value) ? value : LEGACY_PROFILE;
}

/**
 * Which profile(s) a page serves.
 *
 *   - "astrologer" — practitioner-only. A GENERAL-profile user who opens
 *     the URL is redirected to their home surface (never a 403/404: the
 *     page exists, it just isn't for their experience).
 *   - "general" — plain-language-only. Same redirect for ASTROLOGER users.
 *   - "both" — every profile; the safe default for anything unlisted.
 */
export const PROFILE_AUDIENCES = ["astrologer", "general", "both"] as const;

export type ProfileAudience = (typeof PROFILE_AUDIENCES)[number];

export interface ProfilePage {
  /** Dashboard pathname as registered in DASHBOARD_TABS / the router. */
  href: string;
  /** Admin-panel display name (the label the tab is known by). */
  label: string;
  audience: ProfileAudience;
  /** One line for the admin panel's legend: what the page is. */
  description: string;
}

/**
 * Every dashboard surface, with the profile it serves. Entries whose
 * audience is still "both" are shipped surfaces that the GENERAL
 * experience will inherit or replace; reclassifying is a one-line edit
 * plus a test update (lib/user-profile.test.ts pins the registry).
 *
 * Astrology-heavy pages (chart, divisionals, rules, KP) are deliberately
 * classified `astrologer` NOW: the gate redirects GENERAL-profile users
 * away from deep-chart URLs the moment their profile flips — exactly the
 * "user won't understand deep charts" pivot the task calls for — while
 * the plain-language replacements are built under TASK-056.
 */
export const PROFILE_PAGES: ProfilePage[] = [
  {
    href: "/dashboard",
    label: "Daily Brew (home)",
    audience: "both",
    description: "Dashboard home; greets the user and links their active chart's tools.",
  },
  {
    href: "/dashboard/daily-brew",
    label: "Daily Brew",
    audience: "both",
    description: "Per-chart daily panchang and roast ritual (plain-language already).",
  },
  {
    href: "/dashboard/chart",
    label: "Birth Chart",
    audience: "astrologer",
    description: "Full chart reader: North/South charts, divisionals D1-D60, KP, dasha drill-down.",
  },
  {
    href: "/dashboard/chart-lab",
    label: "Chart Lab",
    audience: "both",
    description: "Practice charts and arbitrary-moment charts with profile-appropriate labels and no predictions.",
  },
  {
    href: "/dashboard/research-lab",
    label: "Research Lab",
    audience: "astrologer",
    description: "Premium astrologer browsing of reduced, consented public chart snapshots; free astrologers see only a count.",
  },
  {
    href: "/dashboard/kundlis",
    label: "Saved Charts",
    audience: "both",
    description: "Create and manage saved birth charts.",
  },
  {
    href: "/dashboard/family",
    label: "Family",
    audience: "astrologer",
    description: "Up to 4 charts side by side across divisional charts.",
  },
  {
    href: "/dashboard/dream",
    label: "Dream Oracle",
    audience: "both",
    description: "Swapna Prasna dream interpretation (plain-language already).",
  },
  {
    href: "/dashboard/upgrade",
    label: "Upgrade & Credits",
    audience: "both",
    description: "Subscription plans and credit packs.",
  },
  {
    href: "/dashboard/transit",
    label: "Moon Transit",
    audience: "astrologer",
    description: "Transit simulator (a Birth Chart view); redirects to the chart page.",
  },
  {
    href: "/dashboard/rules",
    label: "Rules",
    audience: "astrologer",
    description: "Personal rules engine: build AND/OR astrological condition trees.",
  },
  {
    href: "/dashboard/connected-apps",
    label: "Connected Apps",
    audience: "both",
    description: "OAuth grants the user has given third-party agents.",
  },
];

/** Pages reached from Saved Charts (per-kundli tools); the registry lists their tool segment. */
const KUNDLI_TOOL_AUDIENCES: Record<string, ProfileAudience> = {
  // Tool pages under /dashboard/kundlis/[id]/<tool>, keyed by segment.
  edit: "both",
  "daily-brew": "both",
  "yearly-report": "both",
  chart: "astrologer",
  "coffee-reader": "astrologer",
  synastry: "astrologer",
  "run-rules": "astrologer",
  results: "astrologer",
  predictions: "both",
};

/** Admin-editable classification target: a page or per-kundli tool. */
export interface ProfilePageEntry extends ProfilePage {
  /**
   * The override-table key. Top-level pages use their href
   * ("/dashboard/chart"); per-kundli tools use the bare tool segment
   * ("chart", "synastry", …) since every /dashboard/kundlis/<id>/<tool>
   * URL shares one classification.
   */
  overrideKey: string;
}

/**
 * Every admin-editable classification in one list: the top-level pages
 * followed by the per-kundli tools (keyed by their URL segment). The
 * admin legend renders from this; the override table stores these keys.
 */
export const PROFILE_PAGE_ENTRIES: ProfilePageEntry[] = [
  ...PROFILE_PAGES.map((page) => ({ ...page, overrideKey: page.href })),
  ...Object.entries(KUNDLI_TOOL_AUDIENCES).map(([tool, audience]) => ({
    href: `/dashboard/kundlis/[id]/${tool}`,
    label: `Chart tool: ${tool}`,
    audience,
    description: `Per-kundli ${tool} page (all saved charts share its classification).`,
    overrideKey: tool,
  })),
];

export function isProfileAudience(value: unknown): value is ProfileAudience {
  return (
    typeof value === "string" && (PROFILE_AUDIENCES as readonly string[]).includes(value)
  );
}

/** The registry default for an override key; null for an unknown key. */
export function defaultAudienceForKey(key: string): ProfileAudience | null {
  const entry = PROFILE_PAGE_ENTRIES.find((entry) => entry.overrideKey === key);
  return entry?.audience ?? null;
}

/**
 * Validate an override payload: untrusted rows (the DB or a network body)
 * may only set known keys to known audiences. Unknown keys are dropped,
 * never stored — a page reclassified away in code stops honoring its
 * stale override automatically (same discipline as feature flags).
 */
export function resolveAudienceOverrides(overrides: unknown): Record<string, ProfileAudience> {
  if (overrides === null || typeof overrides !== "object") return {};
  const resolved: Record<string, ProfileAudience> = {};
  for (const [key, audience] of Object.entries(overrides as Record<string, unknown>)) {
    if (isProfileAudience(audience) && defaultAudienceForKey(key) !== null) {
      resolved[key] = audience;
    }
  }
  return resolved;
}

/** A pathname outside the dashboard is never this registry's business. */
export function isDashboardPathname(pathname: string): boolean {
  return pathname === "/dashboard" || pathname.startsWith("/dashboard/");
}

/** Classify a dashboard pathname from the pure registry (no overrides). */
export function profileAudienceForPathname(pathname: string): ProfileAudience {
  return profileAudienceForPathnameWith(pathname, {});
}

/**
 * Override-aware classification: `overrides` maps an overrideKey (a
 * PROFILE_PAGES href or a per-kundli tool segment) to an audience and
 * wins over the registry default. Callers without overrides loaded
 * (chrome before the fetch resolves, tests) use the pure registry —
 * the safe defaults.
 */
export function profileAudienceForPathnameWith(
  pathname: string,
  overrides: Record<string, ProfileAudience>,
): ProfileAudience {
  // Strip any query/hash so "/dashboard/chart?view=transit" classifies as
  // "/dashboard/chart". Callers currently pass clean pathnames, but the
  // stored-tab redirect and chrome hrefs make that easy to regress.
  const path = pathname.split(/[?#]/, 1)[0];
  if (!isDashboardPathname(path)) return "both";

  // Per-kundli tool pages: /dashboard/kundlis/<id>/<tool>[/...]
  const tool = path.match(/^\/dashboard\/kundlis\/[^/]+\/([^/]+)/)?.[1];
  if (tool) return overrides[tool] ?? KUNDLI_TOOL_AUDIENCES[tool] ?? "both";

  // Longest registered href wins, so /dashboard/rules/new falls under /dashboard/rules.
  const page = [...PROFILE_PAGES]
    .sort((a, b) => b.href.length - a.href.length)
    .find(
      (page) =>
        path === page.href ||
        path.startsWith(page.href === "/dashboard" ? "/dashboard/" : `${page.href}/`),
    );
  return (page && (overrides[page.href] ?? page.audience)) ?? "both";
}

/**
 * Override-aware variant of profileCanAccessPathname. An override moves a
 * page between "astrologer" and "general"; "both" (default or overridden)
 * passes for everyone.
 */
export function profileCanAccessPathnameWith(
  profile: UserProfile,
  pathname: string,
  overrides: Record<string, ProfileAudience>,
): boolean {
  const audience = profileAudienceForPathnameWith(pathname, overrides);
  if (audience === "both") return true;
  return (
    (audience === "astrologer" && profile === "ASTROLOGER") ||
    (audience === "general" && profile === "GENERAL")
  );
}

/**
 * May a user with `profile` open `pathname`? Pure; the server-side gate
 * (`assertProfileAccess`) and tests share this so the decision lives in
 * exactly one place.
 */
export function profileCanAccessPathname(profile: UserProfile, pathname: string): boolean {
  return profileCanAccessPathnameWith(profile, pathname, {});
}

/**
 * Where a blocked user should land. GENERAL users go to the dashboard
 * home (their Daily Brew) — never into a redirect loop by pointing at the
 * page they were blocked from. ASTROLOGER users blocked from a
 * general-only page (once one exists) likewise go home.
 */
export const PROFILE_REDIRECT_HREF = "/dashboard";
