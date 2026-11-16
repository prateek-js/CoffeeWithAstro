/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";

import type { ConsultationPackage } from "@/lib/contact-config";

jest.mock("@/components/chrome/ThemeToggle", () => ({ ThemeToggle: () => null }));
jest.mock("@/lib/feature-flags-server", () => ({
  loadFeatureModes: jest.fn().mockResolvedValue({ pricing_page: "VISIBLE" }),
}));
jest.mock("@/lib/consultation-packages-server", () => ({
  loadConsultationPackages: jest.fn(),
}));

import { loadConsultationPackages } from "@/lib/consultation-packages-server";

import ContactUsPage from "./page";

const loader = loadConsultationPackages as jest.Mock;

const PACKAGES: ConsultationPackage[] = [
  {
    id: "quick-chat",
    index: "01",
    title: "Quick Chat",
    priceInr: 275,
    duration: "10 min",
    scope: "One question",
    summary: "A short call.",
    includes: ["Call"],
  },
];

async function renderPage(plan?: string) {
  render(await ContactUsPage({ searchParams: Promise.resolve({ plan }) }));
}

describe("ContactUsPage", () => {
  beforeEach(() => jest.clearAllMocks());

  it("renders the packages returned by the loader", async () => {
    loader.mockResolvedValue(PACKAGES);
    await renderPage();

    expect(screen.getByRole("radio", { name: /Quick Chat/i })).toBeInTheDocument();
    expect(screen.getAllByText("₹275").length).toBeGreaterThanOrEqual(1);
  });

  it("renders an empty state without crashing when there are no packages", async () => {
    loader.mockResolvedValue([]);
    await renderPage("anything");

    expect(
      screen.getByText(/No consultation sessions are available right now/i),
    ).toBeInTheDocument();
  });
});
