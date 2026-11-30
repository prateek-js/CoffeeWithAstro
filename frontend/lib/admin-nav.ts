/**
 * The single admin navigation list (Task 2 of the admin portal UI cleanup).
 *
 * One array feeds everything that shows admin navigation — the sidebar
 * (layout) and the grouped home page — so a page added under
 * `app/admin/(panel)` without a nav entry, or the reverse, fails the
 * parity test in `admin-nav.test.ts` instead of shipping half-wired.
 */

export interface AdminNavItem {
  href: string;
  label: string;
  description: string;
}

export interface AdminNavGroup {
  id: string;
  label: string;
  items: AdminNavItem[];
}

const ADMIN_BASE = "/admin";

export const ADMIN_NAV: AdminNavGroup[] = [
  {
    id: "overview",
    label: "Overview",
    items: [
      {
        href: "/admin",
        label: "Home",
        description: "The admin control panel home.",
      },
    ],
  },
  {
    id: "rules",
    label: "Rules",
    items: [
      {
        href: "/admin/rules",
        label: "All rules",
        description: "Every rule in the app, from every user.",
      },
      {
        href: "/admin/condition-types",
        label: "Condition types",
        description: "The kinds of checks a rule can use.",
      },
      {
        href: "/admin/categories",
        label: "Categories",
        description: "Groupings rules are reported under.",
      },
      {
        href: "/admin/verify",
        label: "Rule verification",
        description: "Check rules against saved charts.",
      },
    ],
  },
  {
    id: "people",
    label: "People and access",
    items: [
      {
        href: "/admin/users",
        label: "Users",
        description: "Every account, its role, tier and profile.",
      },
    ],
  },
  {
    id: "pricing",
    label: "Pricing and money",
    items: [
      {
        href: "/admin/subscription-plans",
        label: "Subscription plans",
        description: "Recurring plans users can buy.",
      },
      {
        href: "/admin/credit-packs",
        label: "Credit packs",
        description: "Token packs shown in the buy modal.",
      },
      {
        href: "/admin/discount-codes",
        label: "Discount codes",
        description: "Codes that reduce checkout price.",
      },
      {
        href: "/admin/consultation-packages",
        label: "Consultation packages",
        description: "The 1-on-1 session cards on the public site.",
      },
      {
        href: "/admin/three-d-chart",
        label: "3D chart pricing",
        description: "Pay-per-chart pricing for the 3D viewer.",
      },
      {
        href: "/admin/transit-timeline",
        label: "Transit timeline pricing",
        description: "Pricing for the transit timeline tool.",
      },
    ],
  },
  {
    id: "configuration",
    label: "Configuration",
    items: [
      {
        href: "/admin/feature-flags",
        label: "Feature flags",
        description: "Per-feature visibility and tier switches.",
      },
      {
        href: "/admin/settings",
        label: "Settings",
        description: "Global platform settings.",
      },
    ],
  },
  {
    id: "operations",
    label: "Operations",
    items: [
      {
        href: "/admin/deployment",
        label: "Deployment hub",
        description: "Deployment targets and controls.",
      },
    ],
  },
];

/** Every nav item across all groups, in group order. */
export function adminNavFlat(): AdminNavItem[] {
  return ADMIN_NAV.flatMap((group) => group.items);
}

/**
 * The nav item active for a pathname: the one whose href is the longest
 * match for the path. `/admin/rules/abc` highlights All rules; the home
 * href `/admin` matches only `/admin` exactly (it would otherwise match
 * every admin path). Paths outside the admin area match nothing.
 */
export function activeNavItem(pathname: string): AdminNavItem | null {
  let best: AdminNavItem | null = null;
  for (const item of adminNavFlat()) {
    if (!pathnameMatches(item.href, pathname)) {
      continue;
    }
    if (best === null || item.href.length > best.href.length) {
      best = item;
    }
  }
  return best;
}

/**
 * Whether a nav href covers a pathname. Non-home hrefs match themselves
 * and any deeper path (`/admin/rules` covers `/admin/rules/new`) but not
 * a longer sibling segment (`/admin/rules` does not cover `/admin/rulesx`).
 */
function pathnameMatches(href: string, pathname: string): boolean {
  if (href === ADMIN_BASE) {
    return pathname === ADMIN_BASE;
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** The group containing the item active for a pathname, if any. */
export function activeNavGroup(pathname: string): AdminNavGroup | null {
  const item = activeNavItem(pathname);
  if (item === null) {
    return null;
  }
  return ADMIN_NAV.find((group) => group.items.includes(item)) ?? null;
}

/** The route segment an href maps to: "/admin/credit-packs" -> "credit-packs". */
export function adminSlug(href: string): string {
  return href.startsWith(`${ADMIN_BASE}/`) ? href.slice(ADMIN_BASE.length + 1) : "";
}
