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

  it("renders all five tabs with the Daily Brew stay-href (bare /dashboard redirects server-side)", () => {
    useSessionMock.mockReturnValue({ status: "authenticated" });
    render(<DashboardNav />);

    // Tabs renders route-based items as <Link role="tab">.
    const dailyBrew = screen.getByRole("tab", { name: "Daily Brew" });
    expect(dailyBrew).toHaveAttribute("href", "/dashboard?stay=1");
    expect(screen.getByRole("tab", { name: "Dream Oracle" })).toHaveAttribute(
      "href",
      "/dashboard/dream",
    );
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
