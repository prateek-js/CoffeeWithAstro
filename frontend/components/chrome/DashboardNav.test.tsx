/**
 * @jest-environment jsdom
 *
 * Unit tests for `DashboardNav`'s TASK-011 "Set as default" affordance —
 * the optimistic-with-rollback persistence wiring, mirroring
 * `ThemeSwitcher.test.tsx`'s conventions (mocked `useSession`, mocked
 * `fetch`, jsdom). `usePathname` is mocked so the "Birth Chart" tab is
 * active regardless of jsdom's URL.
 */
import "@testing-library/jest-dom";
import { act, render, screen, waitFor } from "@testing-library/react";

import { FeatureFlagsProvider } from "@/components/feature-flags/FeatureFlagsProvider";

const useSessionMock = jest.fn();
const usePathnameMock = jest.fn();

jest.mock("next-auth/react", () => ({
  useSession: () => useSessionMock(),
}));

jest.mock("next/navigation", () => ({
  usePathname: () => usePathnameMock(),
}));

import { DashboardNav } from "./DashboardNav";

describe("DashboardNav (TASK-011 default-tab affordance)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    usePathnameMock.mockReturnValue("/dashboard");
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({}),
    });
  });

  it("renders all five tabs with Daily Brew linking to the redirect route (bare /dashboard redirects to the default tab)", () => {
    useSessionMock.mockReturnValue({ status: "authenticated" });
    render(<DashboardNav />);

    // Tabs renders route-based items as <Link role="tab">.
    const dailyBrew = screen.getByRole("tab", { name: "Daily Brew" });
    expect(dailyBrew).toHaveAttribute("href", "/dashboard/daily-brew");
    expect(screen.getByRole("tab", { name: "Dream Oracle" })).toHaveAttribute(
      "href",
      "/dashboard/dream",
    );
  });

  it.each([
    ["/dashboard/kundlis/k1/daily-brew", "Daily Brew"],
    ["/dashboard/kundlis/k1/coffee-reader", "Birth Chart"],
    ["/dashboard/kundlis/k1/synastry", "Birth Chart"],
    ["/dashboard/kundlis", "Saved Charts"],
    ["/dashboard/kundlis/k1/edit", "Saved Charts"],
  ])("highlights the right tab for %s", (path, tabName) => {
    useSessionMock.mockReturnValue({ status: "authenticated" });
    usePathnameMock.mockReturnValue(path);
    render(<DashboardNav />);

    const selected = screen
      .getAllByRole("tab")
      .filter((tab) => tab.getAttribute("aria-selected") === "true");
    expect(selected.map((tab) => tab.textContent)).toEqual([tabName]);
  });

  it("hides the set-default affordance from unauthenticated visitors", () => {
    useSessionMock.mockReturnValue({ status: "unauthenticated" });
    render(<DashboardNav />);

    expect(screen.queryByTestId("set-default-tab--dashboard-chart")).toBeNull();
  });

  it("authenticated: Set as default PATCHes the active tab and flips to the star state", async () => {
    useSessionMock.mockReturnValue({ status: "authenticated" });
    usePathnameMock.mockReturnValue("/dashboard/dream");
    render(<DashboardNav />);

    const button = screen.getByTestId("set-default-tab--dashboard-dream");
    expect(button).toHaveTextContent("Set as default");

    await act(async () => {
      button.click();
    });

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        "/api/preferences/dashboard-tab",
        expect.objectContaining({
          method: "PATCH",
          body: JSON.stringify({ tab: "/dashboard/dream" }),
        }),
      );
    });
    expect(screen.getByTestId("set-default-tab--dashboard-dream")).toHaveTextContent(
      "★ Default tab",
    );
  });

  it("rolls back the star state when the PATCH fails (server rejects)", async () => {
    useSessionMock.mockReturnValue({ status: "authenticated" });
    usePathnameMock.mockReturnValue("/dashboard/dream");
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 401 });
    render(<DashboardNav />);

    const button = screen.getByTestId("set-default-tab--dashboard-dream");
    await act(async () => {
      button.click();
    });

    await waitFor(() => {
      expect(screen.getByTestId("set-default-tab--dashboard-dream")).toHaveTextContent(
        "Set as default",
      );
    });
    expect(button).toHaveAttribute("aria-pressed", "false");
  });

  it("rolls back when the network call itself fails", async () => {
    useSessionMock.mockReturnValue({ status: "authenticated" });
    usePathnameMock.mockReturnValue("/dashboard/dream");
    global.fetch = jest.fn().mockRejectedValue(new Error("offline"));
    render(<DashboardNav />);

    const button = screen.getByTestId("set-default-tab--dashboard-dream");
    await act(async () => {
      button.click();
    });

    await waitFor(() => {
      expect(screen.getByTestId("set-default-tab--dashboard-dream")).toHaveTextContent(
        "Set as default",
      );
    });
  });
});

describe("DashboardNav feature flags (TASK-039)", () => {
  function withFlags(flags: Record<string, string> | "pending") {
    global.fetch = jest.fn((url: string) => {
      if (url === "/api/feature-flags") {
        return flags === "pending"
          ? new Promise(() => {})
          : Promise.resolve({ ok: true, status: 200, json: async () => ({ flags }) });
      }
      return Promise.resolve({ ok: true, status: 200, json: async () => ({}) });
    }) as unknown as typeof fetch;
    return render(
      <FeatureFlagsProvider>
        <DashboardNav />
      </FeatureFlagsProvider>,
    );
  }

  beforeEach(() => {
    jest.clearAllMocks();
    usePathnameMock.mockReturnValue("/dashboard");
    useSessionMock.mockReturnValue({ status: "authenticated" });
  });

  it("drops the Dream Oracle tab when dream_oracle is hidden, keeping the other tabs", async () => {
    withFlags({ dream_oracle: "HIDDEN" });
    await waitFor(() => expect(screen.queryByRole("tab", { name: "Dream Oracle" })).toBeNull());
    expect(await screen.findByRole("tab", { name: "Family" })).toBeInTheDocument();
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
      "Daily Brew",
      "Birth Chart",
      "Saved Charts",
      "Family",
      "Upgrade & Credits",
    ]);
  });

  it("keeps the Family tab for a free user (Premium by default): the page explains the upgrade", async () => {
    withFlags({});
    expect(await screen.findByRole("tab", { name: "Family" })).toHaveAttribute("href", "/dashboard/family");
  });

  it("highlights the Family tab on its page", async () => {
    usePathnameMock.mockReturnValue("/dashboard/family");
    withFlags({});
    const family = await screen.findByRole("tab", { name: "Family" });
    expect(family).toHaveAttribute("aria-selected", "true");
  });

  it("drops the Family tab when family_charts is hidden", async () => {
    withFlags({ family_charts: "HIDDEN" });
    expect(await screen.findByRole("tab", { name: "Dream Oracle" })).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Family" })).toBeNull();
  });

  it("does not flash the tab while flags are still loading", () => {
    withFlags("pending");
    expect(screen.queryByRole("tab", { name: "Dream Oracle" })).toBeNull();
    expect(screen.getAllByRole("tab")).toHaveLength(4);
  });

  it.each(["FREE", "DISABLED"])("keeps the Dream Oracle tab when dream_oracle is %s", async (mode) => {
    withFlags({ dream_oracle: mode });
    expect(await screen.findByRole("tab", { name: "Dream Oracle" })).toHaveAttribute("href", "/dashboard/dream");
    expect(await screen.findByRole("tab", { name: "Family" })).toBeInTheDocument();
    expect(screen.getAllByRole("tab")).toHaveLength(6);
  });

  it("falls back to the first tab as active when the current tab is hidden", async () => {
    usePathnameMock.mockReturnValue("/dashboard/dream");
    withFlags({ dream_oracle: "HIDDEN" });
    await waitFor(() => expect(screen.queryByRole("tab", { name: "Dream Oracle" })).toBeNull());
    expect(screen.getByRole("tab", { name: "Daily Brew" })).toHaveAttribute("aria-selected", "true");
  });
});
