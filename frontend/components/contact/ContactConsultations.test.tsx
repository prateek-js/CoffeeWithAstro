/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen } from "@testing-library/react";
import { ContactConsultations } from "@/components/contact/ContactConsultations";
import {
  CONTACT_INFO,
  getContactInfo,
  type ConsultationPackage,
} from "@/lib/contact-config";

const CUSTOM_PACKAGES: ConsultationPackage[] = [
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
  {
    id: "long-chat",
    index: "02",
    title: "Long Chat",
    priceInr: 100000,
    duration: "60 min",
    scope: "Everything",
    summary: "A long call.",
    includes: ["Call", "Notes"],
  },
];

describe("ContactConsultations", () => {
  it("renders all five consultation pricing tiers and direct contact channels", () => {
    render(<ContactConsultations />);

    expect(
      screen.getAllByText(/General Consultation on Phone/i).length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.getByText(/Deep Dive — Marriage, Child, Career & Business/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Marriage Compatibility Check/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Couple Analysis/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Family Analysis \(Up to 4 Members\)/i),
    ).toBeInTheDocument();

    expect(screen.getAllByText("₹250").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("₹502")).toHaveLength(2);
    expect(screen.getByText("₹1,006")).toBeInTheDocument();
    expect(screen.getByText("₹2,005")).toBeInTheDocument();

    expect(screen.getByText(CONTACT_INFO.email)).toHaveAttribute(
      "href",
      `mailto:${CONTACT_INFO.email}`,
    );
    expect(
      screen.getByRole("link", { name: CONTACT_INFO.phoneDisplay }),
    ).toHaveAttribute("href", CONTACT_INFO.phoneHref);
  });

  it("updates WhatsApp and email booking links when selecting a tier and entering notes", () => {
    render(<ContactConsultations />);

    const familyOption = screen.getByRole("radio", {
      name: /Family Analysis \(Up to 4 Members\)/i,
    });
    fireEvent.click(familyOption);
    expect(familyOption).toHaveAttribute("aria-checked", "true");

    fireEvent.change(screen.getByLabelText(/Your Name/i), {
      target: { value: "Rohan" },
    });
    fireEvent.change(screen.getByLabelText(/Topic or Birth Details Note/i), {
      target: { value: "12 May 1991, Pune" },
    });

    const whatsappLink = screen.getByRole("link", {
      name: /Connect on WhatsApp/i,
    });
    const whatsappHref = whatsappLink.getAttribute("href") ?? "";
    expect(whatsappHref).toContain(`https://wa.me/${CONTACT_INFO.whatsappDigits}`);
    expect(decodeURIComponent(whatsappHref)).toContain(
      "Family Analysis (Up to 4 Members)",
    );
    expect(decodeURIComponent(whatsappHref)).toContain("₹2,005");
    expect(decodeURIComponent(whatsappHref)).toContain("Name: Rohan");
    expect(decodeURIComponent(whatsappHref)).toContain("12 May 1991, Pune");

    const emailLink = screen.getByRole("link", {
      name: /Send Email Inquiry/i,
    });
    const mailtoHref = emailLink.getAttribute("href") ?? "";
    expect(mailtoHref.startsWith(`mailto:${CONTACT_INFO.email}`)).toBe(true);
    expect(decodeURIComponent(mailtoHref)).toContain(
      "Family Analysis (Up to 4 Members)",
    );
    expect(decodeURIComponent(mailtoHref)).toContain("₹2,005");
  });

  it("renders the packages it is given, with edited prices in the booking links", () => {
    render(<ContactConsultations packages={CUSTOM_PACKAGES} />);

    expect(screen.getAllByText("₹275").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("₹1,00,000")).toBeInTheDocument();
    expect(screen.queryByText(/General Consultation on Phone/i)).not.toBeInTheDocument();

    const whatsappHref =
      screen.getByRole("link", { name: /Connect on WhatsApp/i }).getAttribute("href") ?? "";
    expect(decodeURIComponent(whatsappHref)).toContain("Quick Chat (₹275)");
  });

  it("shows an empty state and still lists contact channels when there are no packages", () => {
    render(<ContactConsultations packages={[]} />);

    expect(
      screen.getByText(/No consultation sessions are available right now/i),
    ).toBeInTheDocument();
    expect(screen.queryByRole("radio")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Connect on WhatsApp/i })).not.toBeInTheDocument();
    expect(screen.getByText(CONTACT_INFO.email)).toHaveAttribute(
      "href",
      `mailto:${CONTACT_INFO.email}`,
    );
    expect(screen.getByRole("link", { name: /Chat Now/i }).getAttribute("href")).toBe(
      `https://wa.me/${CONTACT_INFO.whatsappDigits}`,
    );
  });

  it("falls back to the first card when initialPackageId no longer exists", () => {
    render(<ContactConsultations packages={CUSTOM_PACKAGES} initialPackageId="deleted-id" />);

    expect(screen.getByRole("radio", { name: /Quick Chat/i })).toHaveAttribute(
      "aria-checked",
      "true",
    );
  });

  it("selects the card named by initialPackageId", () => {
    render(<ContactConsultations packages={CUSTOM_PACKAGES} initialPackageId="long-chat" />);

    expect(screen.getByRole("radio", { name: /Long Chat/i })).toHaveAttribute(
      "aria-checked",
      "true",
    );
  });

  it("resolves Vercel CONTACT_* and NEXT_PUBLIC_* env vars dynamically", () => {
    const prev = { ...process.env };
    try {
      process.env.CONTACT_EMAIL = "astro@example.com";
      process.env.CONTACT_PHONE = "+91 98765 43210";
      delete process.env.WHATSAPP_NUMBER;
      delete process.env.NEXT_PUBLIC_WHATSAPP_NUMBER;

      const info = getContactInfo();
      expect(info.email).toBe("astro@example.com");
      expect(info.phoneDisplay).toBe("+91 98765 43210");
      expect(info.phoneHref).toBe("tel:+919876543210");
      expect(info.whatsappDigits).toBe("919876543210");
    } finally {
      process.env = prev;
    }
  });
});
