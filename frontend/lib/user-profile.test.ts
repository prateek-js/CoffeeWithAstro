/**
 * Unit tests for the experience-profile registry (TASK-055) — the single
 * source of truth behind the dashboard profile gate, the admin switcher's
 * live legend, and the sign-up default.
 */
import {
  DEFAULT_SIGNUP_PROFILE,
  LEGACY_PROFILE,
  PROFILE_PAGES,
  USER_PROFILES,
  defaultProfileFor,
  isDashboardPathname,
  isUserProfile,
  profileAudienceForPathname,
  profileCanAccessPathname,
} from "./user-profile";

describe("user-profile registry (TASK-055)", () => {
  it("exactly mirrors the Prisma UserProfile enum's two values", () => {
    expect(USER_PROFILES).toEqual(["ASTROLOGER", "GENERAL"]);
    expect(DEFAULT_SIGNUP_PROFILE).toBe("GENERAL");
    expect(LEGACY_PROFILE).toBe("ASTROLOGER");
  });

  it("validates profile values and nothing else", () => {
    expect(isUserProfile("ASTROLOGER")).toBe(true);
    expect(isUserProfile("GENERAL")).toBe(true);
    expect(isUserProfile("astrologer")).toBe(false);
    expect(isUserProfile("ADMIN")).toBe(false);
    expect(isUserProfile(null)).toBe(false);
    expect(isUserProfile(42)).toBe(false);
  });

  it("falls back to the legacy profile for unknown/null values", () => {
    expect(defaultProfileFor("GENERAL")).toBe("GENERAL");
    expect(defaultProfileFor("ASTROLOGER")).toBe("ASTROLOGER");
    expect(defaultProfileFor(null)).toBe("ASTROLOGER");
    expect(defaultProfileFor("BOTH")).toBe("ASTROLOGER");
    expect(defaultProfileFor(undefined)).toBe("ASTROLOGER");
  });

  it("classifies every dashboard tab href (DASHBOARD_TABS) in the registry", () => {
    // The dashboard chrome renders tabs from DASHBOARD_TABS and filters
    // them through this registry — a missing href would silently render
    // as "both" and never be classifiable.
    const tabHrefs = [
      "/dashboard",
      "/dashboard/chart",
      "/dashboard/kundlis",
      "/dashboard/family",
      "/dashboard/dream",
      "/dashboard/upgrade",
    ];
    for (const href of tabHrefs) {
      expect(PROFILE_PAGES.some((page) => page.href === href)).toBe(true);
    }
  });

  it("every registered page has a label, description and known audience", () => {
    for (const page of PROFILE_PAGES) {
      expect(page.label.length).toBeGreaterThan(0);
      expect(page.description.length).toBeGreaterThan(0);
      expect(["astrologer", "general", "both"]).toContain(page.audience);
    }
  });

  it("no two pages register the same href", () => {
    const hrefs = PROFILE_PAGES.map((page) => page.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });
});

describe("isDashboardPathname", () => {
  it("accepts the dashboard root and everything under it", () => {
    expect(isDashboardPathname("/dashboard")).toBe(true);
    expect(isDashboardPathname("/dashboard/chart")).toBe(true);
    expect(isDashboardPathname("/dashboard/kundlis/k1/edit")).toBe(true);
  });

  it("rejects lookalikes and non-dashboard paths", () => {
    expect(isDashboardPathname("/dashboardx")).toBe(false);
    expect(isDashboardPathname("/signin")).toBe(false);
    expect(isDashboardPathname("/admin/users")).toBe(false);
  });
});

describe("profileAudienceForPathname", () => {
  it("treats non-dashboard paths as open to both", () => {
    expect(profileAudienceForPathname("/signin")).toBe("both");
    expect(profileAudienceForPathname("/pricing")).toBe("both");
  });

  it("astrologer-classified surfaces", () => {
    expect(profileAudienceForPathname("/dashboard/chart")).toBe("astrologer");
    expect(profileAudienceForPathname("/dashboard/family")).toBe("astrologer");
    expect(profileAudienceForPathname("/dashboard/rules")).toBe("astrologer");
    expect(profileAudienceForPathname("/dashboard/rules/new")).toBe("astrologer");
    expect(profileAudienceForPathname("/dashboard/rules/r1/edit")).toBe("astrologer");
    expect(profileAudienceForPathname("/dashboard/transit")).toBe("astrologer");
  });

  it("per-kundli tool pages classify by their tool segment", () => {
    expect(profileAudienceForPathname("/dashboard/kundlis/k1/chart")).toBe("astrologer");
    expect(profileAudienceForPathname("/dashboard/kundlis/k1/coffee-reader")).toBe("astrologer");
    expect(profileAudienceForPathname("/dashboard/kundlis/k1/synastry")).toBe("astrologer");
    expect(profileAudienceForPathname("/dashboard/kundlis/k1/run-rules")).toBe("astrologer");
    expect(profileAudienceForPathname("/dashboard/kundlis/k1/results")).toBe("astrologer");
    expect(profileAudienceForPathname("/dashboard/kundlis/k1/edit")).toBe("both");
    expect(profileAudienceForPathname("/dashboard/kundlis/k1/daily-brew")).toBe("both");
    expect(profileAudienceForPathname("/dashboard/kundlis/k1/yearly-report")).toBe("both");
    expect(profileAudienceForPathname("/dashboard/kundlis/k1/predictions")).toBe("both");
  });

  it("both-classified surfaces (the pre-reclassification safe default)", () => {
    expect(profileAudienceForPathname("/dashboard")).toBe("both");
    expect(profileAudienceForPathname("/dashboard/daily-brew")).toBe("both");
    expect(profileAudienceForPathname("/dashboard/kundlis")).toBe("both");
    expect(profileAudienceForPathname("/dashboard/kundlis/new")).toBe("both");
    expect(profileAudienceForPathname("/dashboard/kundlis/k1")).toBe("both");
    expect(profileAudienceForPathname("/dashboard/dream")).toBe("both");
    expect(profileAudienceForPathname("/dashboard/upgrade")).toBe("both");
    expect(profileAudienceForPathname("/dashboard/connected-apps")).toBe("both");
  });

  it("unregistered dashboard sub-paths default to both", () => {
    expect(profileAudienceForPathname("/dashboard/some-future-page")).toBe("both");
  });

  it("longest registered href wins over shorter prefixes", () => {
    // /dashboard/kundlis/new must not inherit /dashboard/kundlis' entry by
    // accident if it ever gets its own; today the tool regex takes it.
    expect(profileAudienceForPathname("/dashboard/kundlis/new")).toBe("both");
  });

  it("query strings and hashes do not confuse the classification", () => {
    // Moon Transit links to the chart page with ?view=transit; the chrome
    // filters that exact href through the registry.
    expect(profileAudienceForPathname("/dashboard/chart?view=transit")).toBe("astrologer");
    expect(profileAudienceForPathname("/dashboard?stay=1")).toBe("both");
    expect(profileAudienceForPathname("/dashboard/kundlis/k1/chart#section")).toBe("astrologer");
  });
});

describe("profileCanAccessPathname", () => {
  it("both-classified pages are open to every profile", () => {
    for (const profile of USER_PROFILES) {
      expect(profileCanAccessPathname(profile, "/dashboard")).toBe(true);
      expect(profileCanAccessPathname(profile, "/dashboard/dream")).toBe(true);
      expect(profileCanAccessPathname(profile, "/dashboard/kundlis/k1/daily-brew")).toBe(true);
    }
  });

  it("astrologer pages: ASTROLOGER yes, GENERAL no", () => {
    expect(profileCanAccessPathname("ASTROLOGER", "/dashboard/chart")).toBe(true);
    expect(profileCanAccessPathname("GENERAL", "/dashboard/chart")).toBe(false);
    expect(profileCanAccessPathname("ASTROLOGER", "/dashboard/kundlis/k1/run-rules")).toBe(true);
    expect(profileCanAccessPathname("GENERAL", "/dashboard/kundlis/k1/run-rules")).toBe(false);
  });

  it("a GENERAL profile with a stored astrologer-only tab is blocked from it", () => {
    // The /dashboard redirect must skip a stored defaultDashboardTab the
    // profile cannot open — this assertion pins the exact call used there.
    expect(profileCanAccessPathname("GENERAL", "/dashboard/chart")).toBe(false);
    expect(profileCanAccessPathname("ASTROLOGER", "/dashboard/chart")).toBe(true);
  });
});
