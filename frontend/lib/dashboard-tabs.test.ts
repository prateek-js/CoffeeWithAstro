/**
 * Unit tests for the shared dashboard-tab list (TASK-011) — the single
 * source of truth behind DashboardNav's rendering, the preference route's
 * validation, and /dashboard's redirect honoring.
 */
import {
  DEFAULT_DASHBOARD_HREF,
  DAILY_BREW_STAY_HREF,
  DASHBOARD_TABS,
  DAILY_BREW_HREF,
  isDashboardTabHref,
  resolveActiveTabHref,
} from "./dashboard-tabs";

describe("dashboard-tabs (TASK-011 shared source of truth)", () => {
  it("keeps the historical tabs with stable hrefs", () => {
    expect(DASHBOARD_TABS.map((t) => t.href)).toEqual([
      "/dashboard",
      "/dashboard/chart",
      "/dashboard/chart-lab",
      "/dashboard/research-lab",
      "/dashboard/kundlis",
      "/dashboard/family",
      "/dashboard/dream",
      "/dashboard/upgrade",
    ]);
  });

  it("validates exactly the tab hrefs (and nothing else)", () => {
    for (const tab of DASHBOARD_TABS) {
      expect(isDashboardTabHref(tab.href)).toBe(true);
    }
    expect(isDashboardTabHref("/dashboard/nope")).toBe(false);
    expect(isDashboardTabHref("/dashboard/dream/")).toBe(false);
    expect(isDashboardTabHref(null)).toBe(false);
    expect(isDashboardTabHref(42)).toBe(false);
  });

  it("default landing and Daily Brew stay-href stay consistent", () => {
    expect(DEFAULT_DASHBOARD_HREF).toBe("/dashboard");
    // The stay-href must parse to the bare /dashboard path — the server
    // reads only `?stay` from it, and the nav highlights via pathname.
    const url = new URL(DAILY_BREW_STAY_HREF, "http://x");
    expect(url.pathname).toBe(DEFAULT_DASHBOARD_HREF);
    expect(url.searchParams.get("stay")).toBe("1");
  });
});

describe("resolveActiveTabHref (BUG-016/017)", () => {
  it.each([
    ["/dashboard", "/dashboard"],
    ["/dashboard/daily-brew", "/dashboard"],
    ["/dashboard/chart", "/dashboard/chart"],
    ["/dashboard/chart-lab?practice=Moon", "/dashboard/chart-lab"],
    ["/dashboard/kundlis", "/dashboard/kundlis"],
    ["/dashboard/kundlis/new", "/dashboard/kundlis"],
    ["/dashboard/kundlis/k1", "/dashboard/kundlis"],
    ["/dashboard/kundlis/k1/edit", "/dashboard/kundlis"],
    ["/dashboard/kundlis/k1/daily-brew", "/dashboard"],
    ["/dashboard/kundlis/k1/chart", "/dashboard/chart"],
    ["/dashboard/kundlis/k1/coffee-reader", "/dashboard/chart"],
    ["/dashboard/kundlis/k1/run-rules", "/dashboard/chart"],
    ["/dashboard/kundlis/k1/yearly-report", "/dashboard/chart"],
    ["/dashboard/dream", "/dashboard/dream"],
    ["/dashboard/family", "/dashboard/family"],
  ])("%s -> %s", (pathname, expected) => {
    expect(resolveActiveTabHref(pathname, DASHBOARD_TABS)).toBe(expected);
  });

  it("falls back to prefix matching when the owning tab is not visible", () => {
    const withoutChart = DASHBOARD_TABS.filter((t) => t.href !== "/dashboard/chart");
    expect(
      resolveActiveTabHref("/dashboard/kundlis/k1/coffee-reader", withoutChart),
    ).toBe("/dashboard/kundlis");
  });

  it("the Daily Brew nav target is not the bare dashboard route", () => {
    expect(DAILY_BREW_HREF).toBe("/dashboard/daily-brew");
  });
});
