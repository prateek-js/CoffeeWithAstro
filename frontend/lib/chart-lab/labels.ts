import type { UserProfile } from "@/lib/user-profile";

export interface ChartLabLabels {
  ascendant: string;
  moonSign: string;
  house(n: number): string;
  dasha: string;
  retrograde: string;
}

const GENERAL_HOUSES = [
  "self and identity",
  "money and family",
  "communication and siblings",
  "home and foundations",
  "creativity and children",
  "health and routines",
  "partnerships",
  "shared resources and change",
  "learning and beliefs",
  "career and public life",
  "friendships and networks",
  "rest and retreat",
] as const;

function ordinal(n: number): string {
  if (n === 1) return "1st";
  if (n === 2) return "2nd";
  if (n === 3) return "3rd";
  return `${n}th`;
}

export function labelsFor(profile: UserProfile): ChartLabLabels {
  if (profile === "GENERAL") {
    return {
      ascendant: "Rising sign (Ascendant)",
      moonSign: "Moon sign",
      house: (n) => `House ${n}: ${GENERAL_HOUSES[n - 1] ?? "life area"}`,
      dasha: "Planetary period (Dasha)",
      retrograde: "Appearing to move backward",
    };
  }
  return {
    ascendant: "Lagna",
    moonSign: "Moon Rashi",
    house: (n) => `${ordinal(n)} Bhava`,
    dasha: "Vimshottari Dasha",
    retrograde: "Retrograde",
  };
}
