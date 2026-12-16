/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";

const redirectedTo: string[] = [];
jest.mock("next/navigation", () => ({
  redirect: (href: string) => {
    redirectedTo.push(href);
    throw new Error(`redirect:${href}`);
  },
}));

jest.mock("@/auth", () => ({ auth: jest.fn() }));
jest.mock("@/lib/prisma", () => ({
  prisma: {
    kundli: { count: jest.fn() },
    subscription: { findUnique: jest.fn() },
  },
}));
jest.mock("@/lib/app-settings", () => ({ getMaxFreeKundlis: jest.fn() }));
jest.mock("@/lib/feature-flags-server", () => ({ loadFeatureModes: jest.fn() }));
jest.mock("@/lib/profile-guard", () => ({ assertProfileAccess: jest.fn() }));
jest.mock("@/components/feature-flags/FeatureGate", () => ({
  FeatureGate: ({ feature, children }: { feature: string; children: React.ReactNode }) => (
    <section data-testid="chart-lab-feature-gate" data-feature={feature}>{children}</section>
  ),
}));
jest.mock("@/components/chart-lab/ChartLabTabs", () => ({
  ChartLabTabs: (props: {
    profile: string; initialText?: string; initialTab?: string;
    chartCount: number; maxFreeKundlis: number | null; showUpgrade: boolean;
  }) => (
    <div data-testid="chart-lab-tabs"
      data-profile={props.profile}
      data-chart-count={props.chartCount}
      data-max-free={props.maxFreeKundlis ?? "premium"}
      data-show-upgrade={props.showUpgrade}
      data-initial-tab={props.initialTab}
    >{props.initialText}</div>
  ),
}));

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { getMaxFreeKundlis } from "@/lib/app-settings";
import { loadFeatureModes } from "@/lib/feature-flags-server";
import { assertProfileAccess } from "@/lib/profile-guard";
import ChartLabPage from "./page";

const mockedAuth = auth as unknown as jest.Mock;
const mockedCount = prisma.kundli.count as jest.Mock;
const mockedSubscription = prisma.subscription.findUnique as jest.Mock;
const mockedMaxFree = getMaxFreeKundlis as jest.Mock;
const mockedModes = loadFeatureModes as jest.Mock;
const mockedProfile = assertProfileAccess as jest.Mock;

describe("Chart Lab page", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    redirectedTo.length = 0;
    mockedAuth.mockResolvedValue({ user: { id: "user-1", role: "USER" } });
    mockedProfile.mockResolvedValue({ profile: "ASTROLOGER", overrides: {} });
    mockedCount.mockResolvedValue(2);
    mockedSubscription.mockResolvedValue({ tier: "FREE" });
    mockedMaxFree.mockResolvedValue(5);
    mockedModes.mockResolvedValue({ chart_lab: "FREE", upgrade_premium: "FREE" });
  });

  it("redirects signed-out visitors to a same-origin callback preserving the practice link", async () => {
    mockedAuth.mockResolvedValue(null);
    const practice = "Moon & 😀";
    await expect(ChartLabPage({ searchParams: Promise.resolve({ practice }) })).rejects.toThrow("redirect:");
    const callback = new URL(redirectedTo[0], "http://localhost");
    expect(callback.pathname).toBe("/signin");
    const returned = callback.searchParams.get("callbackUrl")!;
    expect(new URL(returned, "http://localhost").pathname).toBe("/dashboard/chart-lab");
    expect(new URL(returned, "http://localhost").searchParams.get("practice")).toBe(practice);
  });

  it.each(["ASTROLOGER", "GENERAL"] as const)("renders for %s with Practice hydration and save-limit data", async (profile) => {
    mockedProfile.mockResolvedValue({ profile, overrides: {} });
    render(await ChartLabPage({ searchParams: Promise.resolve({ practice: "Moon in Rohini" }) }));
    expect(screen.getByTestId("chart-lab-feature-gate")).toHaveAttribute("data-feature", "chart_lab");
    expect(screen.getByTestId("chart-lab-tabs")).toHaveAttribute("data-profile", profile);
    expect(screen.getByTestId("chart-lab-tabs")).toHaveTextContent("Moon in Rohini");
    expect(screen.getByTestId("chart-lab-tabs")).toHaveAttribute("data-chart-count", "2");
    expect(screen.getByTestId("chart-lab-tabs")).toHaveAttribute("data-max-free", "5");
    expect(screen.getByTestId("chart-lab-tabs")).toHaveAttribute("data-show-upgrade", "true");
    expect(mockedProfile).toHaveBeenCalledWith("user-1", "/dashboard/chart-lab");
  });

  it("supports the Moment tab and does not load a free cap for Premium users", async () => {
    mockedSubscription.mockResolvedValue({ tier: "PREMIUM" });
    mockedModes.mockResolvedValue({ chart_lab: "PREMIUM", upgrade_premium: "HIDDEN" });
    render(await ChartLabPage({ searchParams: Promise.resolve({ tab: "moment" }) }));
    expect(screen.getByTestId("chart-lab-tabs")).toHaveAttribute("data-initial-tab", "moment");
    expect(screen.getByTestId("chart-lab-tabs")).toHaveAttribute("data-max-free", "premium");
    expect(screen.getByTestId("chart-lab-tabs")).toHaveAttribute("data-show-upgrade", "false");
    expect(mockedMaxFree).not.toHaveBeenCalled();
  });
});
