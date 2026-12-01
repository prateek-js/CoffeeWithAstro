/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen } from "@testing-library/react";

import type { ConsultationPackage, ContactInfo } from "@/lib/contact-config";

import { GetStartedBand } from "./GetStartedBand";

const CONTACT_INFO: ContactInfo = {
  email: "hello@example.com",
  phoneDisplay: "+91 98200 00000",
  phoneHref: "tel:+919820000000",
  whatsappDisplay: "+91 98200 00000",
  whatsappDigits: "919820000000",
};

const DEFAULT_WHATSAPP_URL = "https://wa.me/919820000000?text=Namaste%20Prateek";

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

const PACKAGES = [pkg("quick-chat", "Quick Chat", 275, "01"), pkg("deep", "Deep Dive", 502, "02")];

function planLinks(): string[] {
  return screen
    .getAllByRole("link")
    .filter((link) => link.getAttribute("href")?.startsWith("/contact-us?plan="))
    .map((link) => link.getAttribute("href") ?? "");
}

function renderBand(props?: Partial<Parameters<typeof GetStartedBand>[0]>) {
  return render(
    <GetStartedBand
      packages={PACKAGES}
      contactInfo={CONTACT_INFO}
      showPlans
      defaultWhatsAppUrl={DEFAULT_WHATSAPP_URL}
      {...props}
    />,
  );
}

describe("GetStartedBand", () => {
  it("shows a Plans and a 1-on-1 Consults tab when showPlans is true", () => {
    renderBand();

    expect(screen.getByRole("tablist", { name: "Get started sections" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Plans" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "1-on-1 Consults" })).toBeInTheDocument();
    // Flag-on intro wording: the plans advertisement is present.
    expect(screen.getByText(/browse subscription plans/i)).toBeInTheDocument();
  });

  it("opens on the Consults tab so today's plan links are in the first paint", () => {
    renderBand();

    expect(screen.getByRole("tab", { name: "1-on-1 Consults" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByRole("tabpanel", { name: "1-on-1 Consults" })).toBeInTheDocument();
    expect(planLinks()).toEqual(["/contact-us?plan=quick-chat", "/contact-us?plan=deep"]);
    // No plans content before the visitor asks for it.
    expect(screen.queryByRole("tabpanel", { name: "Plans" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /view plans/i })).not.toBeInTheDocument();
  });

  it("switches to the Plans tab showing teaser copy and a /pricing link", () => {
    renderBand();

    fireEvent.click(screen.getByRole("tab", { name: "Plans" }));

    expect(screen.getByRole("tabpanel", { name: "Plans" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Plans" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("link", { name: /view plans/i }).getAttribute("href")).toBe("/pricing");
    expect(screen.queryByRole("tabpanel", { name: "1-on-1 Consults" })).not.toBeInTheDocument();
    expect(planLinks()).toEqual([]);
  });

  it("renders no tab bar and no Plans content when showPlans is false", () => {
    renderBand({ showPlans: false });

    expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
    // Only the consults pane exists — never the Plans one.
    expect(screen.queryByRole("tabpanel", { name: "Plans" })).not.toBeInTheDocument();
    expect(screen.getByRole("tabpanel", { name: "1-on-1 Consults" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /view plans/i })).not.toBeInTheDocument();
    // The consults list renders exactly as it did before the band existed.
    expect(planLinks()).toEqual(["/contact-us?plan=quick-chat", "/contact-us?plan=deep"]);
  });

  it("does not advertise plans in the intro when showPlans is false", () => {
    renderBand({ showPlans: false });

    // With pricing_page HIDDEN there are no plans to reach, so the intro
    // must not mention them; the consults wording stays.
    expect(screen.queryByText(/browse subscription plans/i)).not.toBeInTheDocument();
    expect(screen.getByText(/book a live one-on-one consultation/i)).toBeInTheDocument();
  });

  it("renders one /contact-us?plan link per package with the formatted price", () => {
    renderBand();

    expect(planLinks()).toEqual(["/contact-us?plan=quick-chat", "/contact-us?plan=deep"]);
    expect(screen.getByText("₹275")).toBeInTheDocument();
    expect(screen.getByText("₹502")).toBeInTheDocument();
  });

  it("shows the empty-state message when there are no packages", () => {
    renderBand({ packages: [] });

    expect(
      screen.getByText(/No consultation sessions are available right now/i),
    ).toBeInTheDocument();
  });

  it("shows the contact strip email, phone and a WhatsApp link equal to defaultWhatsAppUrl", () => {
    renderBand();

    const emailLink = screen.getByRole("link", { name: "hello@example.com" });
    expect(emailLink.getAttribute("href")).toBe("mailto:hello@example.com");
    const phoneLink = screen.getByRole("link", { name: "+91 98200 00000" });
    expect(phoneLink.getAttribute("href")).toBe("tel:+919820000000");
    const whatsappLink = screen.getByRole("link", { name: /WhatsApp Connect/i });
    expect(whatsappLink.getAttribute("href")).toBe(DEFAULT_WHATSAPP_URL);
  });
});
