/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";

import type { ConsultationPackage } from "@/lib/contact-config";

jest.mock("@/auth", () => ({
  auth: jest.fn().mockResolvedValue(null),
}));
jest.mock("next-auth/react", () => ({
  signIn: jest.fn().mockResolvedValue(undefined),
}));
jest.mock("@/components/chrome/ThemeToggle", () => ({ ThemeToggle: () => null }));
jest.mock("@/components/home/CosmicHeroBrew", () => ({ CosmicHeroBrew: () => null }));
jest.mock("@/components/home/LiveSky", () => ({ LiveSky: () => <div data-testid="mock-live-sky" /> }));
jest.mock("@/lib/feature-flags-server", () => ({
  loadFeatureModes: jest.fn().mockResolvedValue({ pricing_page: "VISIBLE" }),
}));
jest.mock("@/lib/consultation-packages-server", () => ({
  loadConsultationPackages: jest.fn(),
}));

import { auth } from "@/auth";
import { getContactInfo } from "@/lib/contact-config";
import { loadConsultationPackages } from "@/lib/consultation-packages-server";
import { loadFeatureModes } from "@/lib/feature-flags-server";

import Home from "./page";

const authMock = auth as jest.Mock;
const loader = loadConsultationPackages as jest.Mock;
const featureModesLoader = loadFeatureModes as jest.Mock;

function pkg(id: string, title: string, priceInr: number, index: string): ConsultationPackage {
  return {
    id,
    index,
    title,
    priceInr,
    duration: "10 min",
    scope: "One question",
    summary: "Summary",
    includes: ["Call"],
  };
}

async function renderHome() {
  return render(await Home());
}

describe("Home consultation pricing list", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    authMock.mockResolvedValue(null);
    featureModesLoader.mockResolvedValue({ pricing_page: "VISIBLE" });
  });

  it("renders one /contact-us?plan link per loaded package with the loaded price", async () => {
    loader.mockResolvedValue([pkg("quick-chat", "Quick Chat", 275, "01"), pkg("b", "Long Chat", 502, "02")]);
    await renderHome();

    const links = screen
      .getAllByRole("link")
      .filter((link) => link.getAttribute("href")?.startsWith("/contact-us?plan="));
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/contact-us?plan=quick-chat",
      "/contact-us?plan=b",
    ]);
    expect(screen.getByText("₹275")).toBeInTheDocument();
    expect(screen.getByText("Quick Chat")).toBeInTheDocument();
  });

  it("builds the default WhatsApp link from the first loaded package", async () => {
    loader.mockResolvedValue([pkg("quick-chat", "Quick Chat", 275, "01")]);
    await renderHome();

    const href = screen.getByRole("link", { name: /WhatsApp Connect/i }).getAttribute("href") ?? "";
    expect(decodeURIComponent(href)).toContain("Quick Chat (₹275)");
  });

  it("renders without crashing when there are no packages and links to plain WhatsApp", async () => {
    loader.mockResolvedValue([]);
    await renderHome();

    expect(screen.getByText(/No consultation sessions are available right now/i)).toBeInTheDocument();
    const href = screen.getByRole("link", { name: /WhatsApp Connect/i }).getAttribute("href");
    expect(href).toBe(`https://wa.me/${getContactInfo().whatsappDigits}`);
  });
});

describe("Home navigation and live sky section", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    authMock.mockResolvedValue(null);
    featureModesLoader.mockResolvedValue({ pricing_page: "VISIBLE" });
    loader.mockResolvedValue([pkg("quick-chat", "Quick Chat", 275, "01")]);
  });

  it("renders the Live Sky section between the hero and Philosophy", async () => {
    const { container } = await renderHome();

    expect(screen.getByTestId("mock-live-sky")).toBeInTheDocument();
    const liveSkySection = screen.getByTestId("mock-live-sky").closest("section#live-sky");
    expect(liveSkySection).not.toBeNull();

    const order = Array.from(container.querySelectorAll("main section, main [id]")).map(
      (node) => node.id,
    );
    expect(order.indexOf("daily-brew")).toBeLessThan(order.indexOf("live-sky"));
    expect(order.indexOf("live-sky")).toBeLessThan(order.indexOf("philosophy"));
    expect(order.indexOf("philosophy")).toBeLessThan(order.indexOf("get-started"));
  });

  it("exposes nav anchors for daily brew, live sky, philosophy and get started", async () => {
    await renderHome();

    for (const anchor of ["#daily-brew", "#live-sky", "#philosophy", "#get-started"]) {
      const links = screen
        .getAllByRole("link")
        .filter((link) => link.getAttribute("href") === anchor);
      expect(links.length).toBeGreaterThanOrEqual(2);
    }
  });

  it("gives every real landing anchor a responsive sticky-header offset", async () => {
    const { container } = await renderHome();

    for (const id of ["daily-brew", "live-sky", "philosophy"]) {
      expect(container.querySelector(`[id="${id}"]`)).toHaveClass("scroll-mt-40", "md:scroll-mt-24");
    }
    const getStarted = container.querySelector("#get-started");
    expect(getStarted?.parentElement).toHaveClass(
      "[&>#get-started]:scroll-mt-40",
      "md:[&>#get-started]:scroll-mt-24",
    );
  });

  it("keeps compact branding accessible without losing desktop wordmark or header actions", async () => {
    await renderHome();

    const brand = screen.getByRole("link", { name: "CoffeeWithAstro" });
    expect(brand).toHaveAttribute("aria-label", "CoffeeWithAstro");
    expect(brand).toHaveClass("min-h-11", "min-w-11");
    const wordmark = brand.querySelector("span.whitespace-nowrap");
    expect(wordmark).toHaveClass("hidden", "lg:inline", "font-semibold");
    expect(wordmark).not.toHaveClass("font-bold");

    const headerLinks = screen.getAllByRole("link").filter((link) => link.closest("header"));
    for (const link of headerLinks) expect(link).toHaveClass("min-h-11", "min-w-11");

    for (const name of ["Daily Brew", "Live Sky", "Philosophy", "Get started"]) {
      expect(screen.getAllByRole("link", { name })).toHaveLength(2);
    }
    expect(screen.getAllByRole("link", { name: "Contact Us" }).length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Sign In" })).toBeInTheDocument();
  });

  it("shows a direct Dashboard link in the header when the visitor is already signed in", async () => {
    authMock.mockResolvedValueOnce({ user: { id: "u1", name: "Prateek" } });
    await renderHome();

    const dashboardLinks = screen
      .getAllByRole("link")
      .filter((link) => link.getAttribute("href") === "/dashboard");
    expect(dashboardLinks.length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByRole("button", { name: "Sign In" })).not.toBeInTheDocument();
  });

  it("keeps the flag-gated Pricing link and Contact Us link in the nav", async () => {
    await renderHome();

    const pricingLinks = screen
      .getAllByRole("link")
      .filter((link) => link.getAttribute("href") === "/pricing");
    expect(pricingLinks.length).toBeGreaterThanOrEqual(2);
    expect(
      screen.getAllByRole("link").filter((link) => link.getAttribute("href") === "/contact-us")
        .length,
    ).toBeGreaterThan(0);
  });

  it("hides the Pricing link and Plans tab when pricing_page mode is HIDDEN", async () => {
    featureModesLoader.mockResolvedValue({ pricing_page: "HIDDEN" });
    await renderHome();

    expect(
      screen.getAllByRole("link").filter((link) => link.getAttribute("href") === "/pricing"),
    ).toEqual([]);
    expect(screen.queryByRole("tab", { name: "Plans" })).not.toBeInTheDocument();
    expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
    expect(
      screen.getAllByRole("link").filter((link) => link.getAttribute("href")?.startsWith("/contact-us?plan="))
        .length,
    ).toBeGreaterThan(0);
  });
});
