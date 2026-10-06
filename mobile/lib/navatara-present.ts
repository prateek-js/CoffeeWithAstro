/**
 * Presentation helpers shared by `NavataraReportNative` and the PDF HTML
 * builder (`navatara-html.ts`). Mirrors the labels/tones used by web's
 * `NavataraReport.tsx`; the engine itself lives in `navatara.ts`.
 */
import { ordinal, type MatrixPlacement, type OverallRiskLevel, type TaraDefinition } from "@/lib/navatara";
import type { NavataraReportData } from "@/lib/navatara-chart";

export type TransitStatus = "ready" | "loading" | "error" | "missing";

/** Semantic tone; each surface maps it to its own colors (theme tokens on screen, print colors in the PDF). */
export type Tone = "success" | "neutral" | "warning" | "danger";

export const PLANET_GLYPHS: Record<string, string> = {
  Sun: "☉",
  Moon: "☽",
  Mars: "♂",
  Mercury: "☿",
  Jupiter: "♃",
  Venus: "♀",
  Saturn: "♄",
  Rahu: "☊",
  Ketu: "☋",
};

export const NATURE_LABELS: Record<TaraDefinition["type"], string> = {
  BENEFIC: "Benefic",
  MALEFIC: "Malefic",
  NEUTRAL: "Neutral",
};

export const RISK_LABELS: Record<OverallRiskLevel, { label: string; tone: Tone }> = {
  SAFE: { label: "Clear", tone: "success" },
  CAUTION: { label: "Caution", tone: "neutral" },
  HIGH_ALERT: { label: "High alert", tone: "warning" },
  CRITICAL: { label: "Critical", tone: "danger" },
};

export const DISCLAIMER =
  "Navatara is traditional astrological guidance for reflection, not a substitute for professional medical, legal, or financial advice. Never delay urgent medical care because of a chart reading.";

/** Naidhana is red; Vipat/Pratyak use the warning tone. */
export function taraTone(definition: TaraDefinition): Tone {
  if (definition.type === "BENEFIC") return "success";
  if (definition.type === "NEUTRAL") return "neutral";
  return definition.index === 7 ? "danger" : "warning";
}

export function chipLabel(placement: MatrixPlacement): string {
  if (placement.kind !== "transit") return placement.label;
  return `${PLANET_GLYPHS[placement.planet] ?? ""} ${placement.planet}`.trim();
}

export function transitMoonText(data: NavataraReportData, status: TransitStatus): string {
  if (data.transitMoon) {
    return `${data.transitMoon.nakshatraName} (${ordinal(data.transitMoon.taraIndex)} Tara)`;
  }
  return status === "loading" ? "Loading…" : "Unavailable";
}

export function buildReportNotes(data: NavataraReportData, status: TransitStatus): string[] {
  const notes: string[] = [];
  if (!data.hasDasha) notes.push("Dasha data is unavailable for this chart, so Dasha alerts are skipped.");
  if (status === "loading") notes.push("Loading today's transits…");
  else if (status === "error" || status === "missing") {
    notes.push(
      "Live transit data is unavailable, so Gochar alerts are skipped. The base Navatara table is still accurate.",
    );
  }
  return notes;
}
