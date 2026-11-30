/**
 * Task 2 (admin portal UI cleanup): tests for the single admin navigation
 * list in `admin-nav.ts` — the one source of truth that will feed the
 * admin sidebar and the admin home page.
 *
 * The parity tests scan the real filesystem with node:fs, so a page added
 * under `app/admin/(panel)` without a nav entry — or a nav entry whose
 * page was removed — fails here instead of shipping half-wired.
 */
import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

import {
  ADMIN_NAV,
  activeNavGroup,
  activeNavItem,
  adminNavFlat,
  adminSlug,
  type AdminNavGroup,
} from "./admin-nav";

const PANEL_DIR = join(__dirname, "..", "app", "admin", "(panel)");

/** Route segments under app/admin/(panel) that contain a page.tsx, sorted. */
function panelSegments(): string[] {
  return readdirSync(PANEL_DIR)
    .filter((entry) => statSync(join(PANEL_DIR, entry)).isDirectory())
    .filter((entry) => existsSync(join(PANEL_DIR, entry, "page.tsx")))
    .sort();
}

/** The navigation exactly as ruled: groups, labels, hrefs, descriptions, order. */
const EXPECTED_ADMIN_NAV: AdminNavGroup[] = [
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

describe("admin-nav (single navigation source of truth)", () => {
  test("matches the ruled groups, labels, hrefs and descriptions exactly, in order", () => {
    expect(ADMIN_NAV).toEqual(EXPECTED_ADMIN_NAV);
  });

  test("parity: every (panel) page has a nav item and every item's page exists", () => {
    const segments = panelSegments();
    expect(segments.length).toBeGreaterThan(0);

    // The home page is the Overview group's only item, and its page exists.
    const overview = ADMIN_NAV.find((group) => group.label === "Overview");
    expect(overview?.items).toEqual([
      {
        href: "/admin",
        label: "Home",
        description: "The admin control panel home.",
      },
    ]);
    expect(existsSync(join(PANEL_DIR, "page.tsx"))).toBe(true);

    // Every page.tsx under (panel)/<segment> has a nav item /admin/<segment>.
    const hrefs = adminNavFlat().map((item) => item.href);
    for (const segment of segments) {
      expect(hrefs).toContain(`/admin/${segment}`);
    }

    // ...and every non-home nav item's page.tsx exists at its slug.
    for (const item of adminNavFlat()) {
      if (item.href === "/admin") {
        continue;
      }
      expect(existsSync(join(PANEL_DIR, adminSlug(item.href), "page.tsx"))).toBe(
        true,
      );
    }
  });

  test("labels are unique across all groups", () => {
    const labels = adminNavFlat().map((item) => item.label);
    expect(new Set(labels).size).toBe(labels.length);
  });

  test("hrefs are unique and start with /admin", () => {
    const hrefs = adminNavFlat().map((item) => item.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
    for (const href of hrefs) {
      expect(href.startsWith("/admin")).toBe(true);
    }
  });

  test("group ids are unique and every group has at least one item", () => {
    const ids = ADMIN_NAV.map((group) => group.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const group of ADMIN_NAV) {
      expect(group.items.length).toBeGreaterThan(0);
    }
  });

  test("each item has a non-empty description", () => {
    for (const item of adminNavFlat()) {
      expect(item.description.trim().length).toBeGreaterThan(0);
    }
  });
});

describe("adminNavFlat", () => {
  test("returns every item from every group, in order", () => {
    expect(adminNavFlat()).toEqual(ADMIN_NAV.flatMap((group) => group.items));
  });
});

describe("activeNavItem", () => {
  test("the longest matching href wins", () => {
    const item = activeNavItem("/admin/rules/new");
    expect(item?.href).toBe("/admin/rules");
    expect(item?.label).toBe("All rules");
  });

  test("the home path matches only /admin exactly", () => {
    expect(activeNavItem("/admin")?.href).toBe("/admin");
    expect(activeNavItem("/admin")?.label).toBe("Home");
  });

  test("unknown paths match nothing", () => {
    expect(activeNavItem("/admin/unknown")).toBeNull();
    expect(activeNavItem("/dashboard")).toBeNull();
  });

  test("does not match on a partial segment", () => {
    expect(activeNavItem("/admin/rulesx")).toBeNull();
  });
});

describe("activeNavGroup", () => {
  test("returns the group owning the active item", () => {
    expect(activeNavGroup("/admin")?.label).toBe("Overview");
    expect(activeNavGroup("/admin/rules/abc")?.label).toBe("Rules");
    expect(activeNavGroup("/admin/credit-packs")?.label).toBe(
      "Pricing and money",
    );
    expect(activeNavGroup("/admin/deployment")?.label).toBe("Operations");
  });

  test("returns null when no item matches", () => {
    expect(activeNavGroup("/admin/unknown")).toBeNull();
  });
});

describe("adminSlug", () => {
  test("strips the /admin prefix", () => {
    expect(adminSlug("/admin/credit-packs")).toBe("credit-packs");
    expect(adminSlug("/admin/rules")).toBe("rules");
    expect(adminSlug("/admin")).toBe("");
  });
});
