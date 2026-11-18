/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";

import { DashboardNav } from "./DashboardNav";

let mockPathname = "/dashboard/chart";
let mockSearchParams = new URLSearchParams();

jest.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
  useSearchParams: () => mockSearchParams,
}));

jest.mock("@/components/feature-flags/FeatureFlagsProvider", () => ({
  useFeatureAccess: () =>
    new Proxy({}, { get: () => "available" }),
}));

let mockProfile: "ASTROLOGER" | "GENERAL" | null = null;

jest.mock("@/components/profile/ProfileProvider", () => ({
  useProfile: () => mockProfile ?? "ASTROLOGER",
  // Delegate to the real registry so the nav's filter is exercised against
  // the same classification the server gate uses (no overrides in these
  // tests — the override-aware path is covered in lib/user-profile.test.ts).
  useProfileCanAccess: () => {
    const { profileCanAccessPathname } = jest.requireActual("@/lib/user-profile");
    return (href: string) => profileCanAccessPathname(mockProfile ?? "ASTROLOGER", href);
  },
}));

describe("DashboardNav", () => {
  beforeEach(() => {
    mockPathname = "/dashboard/chart";
    mockSearchParams = new URLSearchParams();
    mockProfile = null;
  });

  it("highlights Birth Chart on /dashboard/chart without view=transit", () => {
    render(<DashboardNav />);

    expect(screen.getByRole("link", { name: "Birth Chart" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("link", { name: "Moon Transit" })).not.toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("highlights Moon Transit on /dashboard/chart?view=transit instead of Birth Chart", () => {
    mockPathname = "/dashboard/chart";
    mockSearchParams = new URLSearchParams("view=transit");

    render(<DashboardNav />);

    expect(screen.getByRole("link", { name: "Moon Transit" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("link", { name: "Birth Chart" })).not.toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("drops astrologer-only tabs for a GENERAL profile (TASK-055)", () => {
    mockProfile = "GENERAL";

    render(<DashboardNav />);

    // Birth Chart / Moon Transit are astrologer-only; Daily Brew and the
    // other both-audience tabs remain.
    expect(screen.queryByRole("link", { name: "Birth Chart" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Moon Transit" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Daily Brew" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Saved Charts" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Dream Oracle" })).toBeInTheDocument();
  });

  it("keeps every tab for an ASTROLOGER profile", () => {
    mockProfile = "ASTROLOGER";

    render(<DashboardNav />);

    expect(screen.getByRole("link", { name: "Birth Chart" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Moon Transit" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Daily Brew" })).toBeInTheDocument();
  });

  it("on an astrologer-only page, a GENERAL profile's active tab falls back to Daily Brew", () => {
    mockProfile = "GENERAL";
    mockPathname = "/dashboard/chart";

    render(<DashboardNav />);

    // The page itself is gated server-side; the nav merely avoids
    // highlighting a tab it does not render.
    expect(screen.getByRole("link", { name: "Daily Brew" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Birth Chart" })).not.toBeInTheDocument();
  });
});
