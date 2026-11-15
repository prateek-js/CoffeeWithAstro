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

describe("DashboardNav", () => {
  beforeEach(() => {
    mockPathname = "/dashboard/chart";
    mockSearchParams = new URLSearchParams();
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
});
