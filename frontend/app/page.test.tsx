/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";

import type { ConsultationPackage } from "@/lib/contact-config";

jest.mock("@/components/chrome/ThemeToggle", () => ({ ThemeToggle: () => null }));
jest.mock("@/components/home/CosmicHeroBrew", () => ({ CosmicHeroBrew: () => null }));
jest.mock("@/lib/feature-flags-server", () => ({
  loadFeatureModes: jest.fn().mockResolvedValue({ pricing_page: "VISIBLE" }),
}));
jest.mock("@/lib/consultation-packages-server", () => ({
  loadConsultationPackages: jest.fn(),
}));

import { getContactInfo } from "@/lib/contact-config";
import { loadConsultationPackages } from "@/lib/consultation-packages-server";

import Home from "./page";

const loader = loadConsultationPackages as jest.Mock;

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

describe("Home consultation pricing list", () => {
  beforeEach(() => jest.clearAllMocks());

  it("renders one /contact-us?plan link per loaded package with the loaded price", async () => {
    loader.mockResolvedValue([pkg("quick-chat", "Quick Chat", 275, "01"), pkg("b", "Long Chat", 502, "02")]);
    render(await Home());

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
    render(await Home());

    const href = screen.getByRole("link", { name: /WhatsApp Connect/i }).getAttribute("href") ?? "";
    expect(decodeURIComponent(href)).toContain("Quick Chat (₹275)");
  });

  it("renders without crashing when there are no packages and links to plain WhatsApp", async () => {
    loader.mockResolvedValue([]);
    render(await Home());

    expect(screen.getByText(/No consultation sessions are available right now/i)).toBeInTheDocument();
    const href = screen.getByRole("link", { name: /WhatsApp Connect/i }).getAttribute("href");
    expect(href).toBe(`https://wa.me/${getContactInfo().whatsappDigits}`);
  });
});
