/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";

const redirects: string[] = [];
jest.mock("next/navigation", () => ({
  redirect: (href: string) => { redirects.push(href); throw new Error(`redirect:${href}`); },
}));
jest.mock("@/auth", () => ({ auth: jest.fn() }));
jest.mock("@/lib/prisma", () => ({ prisma: { publicChart: { count: jest.fn() } } }));
jest.mock("@/lib/profile-guard", () => ({ assertProfileAccess: jest.fn() }));
jest.mock("@/lib/subscription-tier-server", () => ({ getUserTier: jest.fn() }));
jest.mock("@/lib/feature-flags-server", () => ({ loadFeatureModes: jest.fn() }));
jest.mock("@/components/feature-flags/FeatureGate", () => ({
  FeatureGate: ({ feature }: { feature: string }) => <div data-testid="research-feature-gate" data-feature={feature} />,
}));
jest.mock("@/components/research/ResearchLab", () => ({
  ResearchLab: () => <div data-testid="premium-research-lab" />,
}));
jest.mock("@/components/research/ResearchTeaser", () => ({
  ResearchTeaser: ({ count }: { count: number }) => <div data-testid="research-teaser">{count}</div>,
}));

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { assertProfileAccess } from "@/lib/profile-guard";
import { getUserTier } from "@/lib/subscription-tier-server";
import { loadFeatureModes } from "@/lib/feature-flags-server";
import ResearchLabPage from "./page";

const mockedAuth = auth as unknown as jest.Mock;
const mockedCount = prisma.publicChart.count as jest.Mock;
const mockedProfile = assertProfileAccess as jest.Mock;
const mockedTier = getUserTier as jest.Mock;
const mockedModes = loadFeatureModes as jest.Mock;
const fetchMock = jest.fn();

describe("Research Lab page", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    redirects.length = 0;
    global.fetch = fetchMock;
    mockedAuth.mockResolvedValue({ user: { id: "u1", role: "USER" } });
    mockedProfile.mockResolvedValue({ profile: "ASTROLOGER", overrides: {} });
    mockedModes.mockResolvedValue({ research_lab: "PREMIUM", upgrade_premium: "FREE" });
  });

  it("redirects signed-out visitors before loading any data", async () => {
    mockedAuth.mockResolvedValue(null);
    await expect(ResearchLabPage()).rejects.toThrow("redirect:/signin");
    expect(mockedCount).not.toHaveBeenCalled();
  });

  it("uses the profile gate before tier or count work", async () => {
    mockedProfile.mockRejectedValue(new Error("redirect:/dashboard"));
    await expect(ResearchLabPage()).rejects.toThrow("redirect:/dashboard");
    expect(mockedTier).not.toHaveBeenCalled();
    expect(mockedCount).not.toHaveBeenCalled();
  });

  it("gives a free astrologer only the server-fetched count teaser", async () => {
    mockedTier.mockResolvedValue("FREE");
    mockedCount.mockResolvedValue(42);
    render(await ResearchLabPage());
    expect(screen.getByTestId("research-teaser")).toHaveTextContent("42");
    expect(screen.queryByTestId("premium-research-lab")).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("renders the Premium research browser without loading the free count", async () => {
    mockedTier.mockResolvedValue("PREMIUM");
    render(await ResearchLabPage());
    expect(screen.getByTestId("premium-research-lab")).toBeInTheDocument();
    expect(mockedCount).not.toHaveBeenCalled();
  });

  it("keeps the feature hidden without loading a count or browser", async () => {
    mockedModes.mockResolvedValue({ research_lab: "HIDDEN", upgrade_premium: "FREE" });
    mockedTier.mockResolvedValue("FREE");
    render(await ResearchLabPage());
    expect(screen.getByTestId("research-feature-gate")).toHaveAttribute("data-feature", "research_lab");
    expect(screen.queryByTestId("research-teaser")).not.toBeInTheDocument();
    expect(mockedCount).not.toHaveBeenCalled();
  });
});
