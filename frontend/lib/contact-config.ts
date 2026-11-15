export interface ConsultationPackage {
  id: string;
  index: string;
  title: string;
  priceInr: number;
  duration: string;
  scope: string;
  summary: string;
  includes: string[];
}

export interface ConsultationInquiryNotes {
  name?: string;
  topicOrBirthDetails?: string;
  preferredSlot?: string;
}

export interface ContactInfo {
  email: string;
  phoneDisplay: string;
  phoneHref: string;
  whatsappDisplay: string;
  whatsappDigits: string;
}

function normalizePhoneHref(phone: string): string {
  const cleaned = phone.replace(/[^\d+]/g, "");
  return `tel:${cleaned || "+919820000000"}`;
}

function normalizeWhatsappDigits(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits || "919820000000";
}

export function getContactInfo(): ContactInfo {
  const email =
    process.env.CONTACT_EMAIL?.trim() ||
    process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim() ||
    "prateekdesai1990@gmail.com";

  const phoneDisplay =
    process.env.CONTACT_PHONE?.trim() ||
    process.env.NEXT_PUBLIC_CONTACT_PHONE?.trim() ||
    "+91 98200 00000";

  const whatsappDisplay =
    process.env.WHATSAPP_NUMBER?.trim() ||
    process.env.NEXT_PUBLIC_WHATSAPP_NUMBER?.trim() ||
    phoneDisplay;

  return {
    email,
    phoneDisplay,
    phoneHref: normalizePhoneHref(phoneDisplay),
    whatsappDisplay,
    whatsappDigits: normalizeWhatsappDigits(whatsappDisplay),
  };
}

export const CONTACT_INFO: ContactInfo = getContactInfo();

export const CONSULTATION_PACKAGES: ConsultationPackage[] = [
  {
    id: "general-phone",
    index: "01",
    title: "General Consultation on Phone",
    priceInr: 250,
    duration: "15-20 min phone call",
    scope: "Single focus area",
    summary:
      "Focused one-on-one verbal guidance on an immediate question, current planetary transit mood, or short-term decision.",
    includes: [
      "Direct phone consultation",
      "Current Dasha and Gochar transit check",
      "Actionable clarity for your key question",
    ],
  },
  {
    id: "deep-dive",
    index: "02",
    title: "Deep Dive — Marriage, Child, Career & Business",
    priceInr: 502,
    duration: "45 min detailed session",
    scope: "Natal + Divisional chart",
    summary:
      "Comprehensive reading tailored to marriage timing, progeny, career progression, or business strategy using divisional charts.",
    includes: [
      "Lagna + D9/D10/D7 divisional review",
      "12 to 24 month planetary timeline",
      "Targeted guidance and practical remedies",
    ],
  },
  {
    id: "marriage-compatibility",
    index: "03",
    title: "Marriage Compatibility Check",
    priceInr: 502,
    duration: "40 min synastry review",
    scope: "Two prospective charts",
    summary:
      "Thorough Vedic Kundli matching beyond surface scorecards—evaluating Navamsha strength, Doshas, and long-term temperament.",
    includes: [
      "Ashtakoot Milan and Manglik analysis",
      "Emotional, financial, and family synergy",
      "Auspicious period and alignment notes",
    ],
  },
  {
    id: "couple-analysis",
    index: "04",
    title: "Couple Analysis",
    priceInr: 1006,
    duration: "60 min dual-chart consultation",
    scope: "Both partners together",
    summary:
      "Full comparative reading of both partners' horoscopes, intersecting Mahadasha cycles, communication rhythms, and shared milestones.",
    includes: [
      "Complete study of both natal charts",
      "Shared wealth, career, and home timings",
      "Combined Q&A session for both partners",
    ],
  },
  {
    id: "family-analysis",
    index: "05",
    title: "Family Analysis (Up to 4 Members)",
    priceInr: 2005,
    duration: "90 min household session",
    scope: "Up to 4 family charts",
    summary:
      "Holistic multi-chart consultation aligning parents and children—covering education, career paths, property, and household harmony.",
    includes: [
      "Up to 4 family birth charts analyzed",
      "Cross-chart dynamics and supportive periods",
      "Structured follow-up summary of key dates",
    ],
  },
];

export function formatInr(amount: number): string {
  return `₹${amount.toLocaleString("en-IN")}`;
}

export function buildConsultationMessage(
  pkg: ConsultationPackage,
  notes?: ConsultationInquiryNotes,
): string {
  const lines = [
    `Namaste Prateek, I would like to book a consultation:`,
    `Session: ${pkg.title} (${formatInr(pkg.priceInr)})`,
  ];

  if (notes?.name?.trim()) {
    lines.push(`Name: ${notes.name.trim()}`);
  }
  if (notes?.preferredSlot?.trim()) {
    lines.push(`Preferred Time: ${notes.preferredSlot.trim()}`);
  }
  if (notes?.topicOrBirthDetails?.trim()) {
    lines.push(`Notes / Birth Details: ${notes.topicOrBirthDetails.trim()}`);
  } else {
    lines.push(
      `Please share your available slots and let me know what birth details to send.`,
    );
  }

  return lines.join("\n");
}

export function buildWhatsAppUrl(
  pkg: ConsultationPackage,
  notes?: ConsultationInquiryNotes,
  contactInfo: ContactInfo = CONTACT_INFO,
): string {
  const message = buildConsultationMessage(pkg, notes);
  return `https://wa.me/${contactInfo.whatsappDigits}?text=${encodeURIComponent(message)}`;
}

export function buildMailtoUrl(
  pkg: ConsultationPackage,
  notes?: ConsultationInquiryNotes,
  contactInfo: ContactInfo = CONTACT_INFO,
): string {
  const subject = `Consultation Request: ${pkg.title} (${formatInr(pkg.priceInr)})`;
  const body = buildConsultationMessage(pkg, notes);
  return `mailto:${contactInfo.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
