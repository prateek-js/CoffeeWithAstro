/**
 * Types and pure helpers for the Yearly Report (plan YR-09).
 *
 * The types are the frontend's single source of truth for the
 * POST /yearly-report contract — they mirror
 * `backend/app/schemas/yearly_report.py` one-for-one, so a backend field
 * rename fails the build here too. The helpers are pure and unit-tested;
 * components and the hook share them.
 *
 * Degraded contract (from the backend schema): a `degraded: true` response
 * still carries every deterministic fact and highlight card, but the AI
 * bodies/sections/synthesis are null/empty and the quota charge was
 * refunded server-side.
 */

export type ReportFraming = "past" | "current" | "future";
export type HighlightLens = "parashari" | "jaimini" | "both";
export type HighlightTag = "strong" | "moderate" | "watchful";
export type DashaLevel = "maha" | "antar" | "pratyantar";
export type CharaLevel = "maha" | "antar";
export type GocharKind = "success" | "friction";
export type ReportEngine = "premium_thinking" | "free_lite";

export interface ReportIdentity {
  rashi: string;
  nakshatra: string;
  pada: number;
  lagna: string;
  atmakaraka_planet: string;
  atmakaraka_sign: string;
}

export interface YearlyHighlight {
  id: string;
  title: string;
  when: string;
  lens: HighlightLens;
  tag: HighlightTag;
  driver: string;
  body: string | null;
}

export interface DashaPeriod {
  level: DashaLevel;
  lord: string;
  start: string;
  end: string;
}

export interface TransitEvent {
  planet: "Jupiter" | "Saturn" | "Rahu" | "Ketu";
  date: string;
  from_sign: string;
  to_sign: string;
  house_from_lagna: number;
  house_from_moon: number;
}

export interface SadeSatiSpan {
  phase_at_start: string;
  phase_at_end: string;
  changed: boolean;
}

export interface ReportSection {
  key: string;
  title: string;
  body: string;
}

export interface ParashariLens {
  periods: DashaPeriod[];
  transits: TransitEvent[];
  sade_sati: SadeSatiSpan;
  sections: ReportSection[];
}

export interface CharaDashaRow {
  sign: string;
  level: CharaLevel;
  start: string;
  end: string;
  house_from_lagna: number;
}

export interface GocharTrigger {
  karaka: string;
  planet: "Jupiter" | "Saturn" | "Rahu" | "Ketu";
  sign: string;
  starts_on: string;
  ends_on: string;
  relation: "occupies" | "aspects";
  target: "karaka sign" | "dasha sign";
  kind: GocharKind;
}

export interface JaiminiLens {
  chara_dasha: CharaDashaRow[];
  gochar: GocharTrigger[];
  sections: ReportSection[];
}

export interface RuleMatch {
  name: string;
  sentiment: string | null;
  strength: number | null;
  summary: string | null;
}

export interface YearlyReportResult {
  year: number;
  framing: ReportFraming;
  identity: ReportIdentity;
  highlights: YearlyHighlight[];
  parashari: ParashariLens;
  jaimini: JaiminiLens;
  rules_matches: RuleMatch[];
  synthesis: { body: string } | null;
  degraded: boolean;
  engine: ReportEngine;
  free_questions_remaining: number;
  token_balance: number;
}

/** How far ahead a report may look — must match the backend router's _FUTURE_YEARS. */
export const FUTURE_YEARS = 5;

/**
 * The selectable year range for a kundli: [birthYear, currentYear + 5].
 * The backend validates the same bounds (422 outside), so the picker
 * clamping here keeps requests in-range by construction.
 */
export function yearBounds(birthYear: number, now: Date): { min: number; max: number } {
  const current = now.getFullYear();
  return { min: birthYear, max: current + FUTURE_YEARS };
}

/** Reader-facing label for a report's framing. */
export function framingLabel(framing: ReportFraming): string {
  switch (framing) {
    case "past":
      return "Looking back";
    case "future":
      return "Looking ahead";
    default:
      return "This year";
  }
}

/**
 * Tailwind classes for a highlight tag, from theme tokens only (no hex) —
 * the dataviz-free badge treatment the rest of the app uses.
 */
export function tagStyle(tag: HighlightTag): string {
  switch (tag) {
    case "strong":
      return "bg-success/15 text-success border border-success/30";
    case "watchful":
      return "bg-warning/15 text-warning border border-warning/30";
    default:
      return "bg-foreground/10 text-foreground border border-border";
  }
}

/** Human label for a tag badge. */
export function tagLabel(tag: HighlightTag): string {
  switch (tag) {
    case "strong":
      return "Strong";
    case "watchful":
      return "Watchful";
    default:
      return "Moderate";
  }
}

/**
 * Format a card's `when` for display: ISO dates render as "14 Jul 2026",
 * ranges ("2026-03-01 → 2026-08-30") render with both ends formatted;
 * anything non-ISO passes through untouched ("throughout 2026").
 */
export function formatWhen(when: string): string {
  const parts = when.split(" → ").map((part) => formatIsoDate(part));
  return parts.join(" → ");
}

function formatIsoDate(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return value;
  const [, year, month, day] = match;
  const monthNames = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];
  return `${parseInt(day, 10)} ${monthNames[parseInt(month, 10) - 1]} ${year}`;
}

/**
 * The Save-as-PDF filename (also the document title during print):
 * "yearly-report-<slug>-<year>". Plain ASCII, no spaces.
 */
export function reportFileName(kundliName: string, year: number): string {
  const slug = kundliName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `yearly-report-${slug || "chart"}-${year}`;
}

/** The AI's written sections in reading order, merged across both internal blocks. */
export function detailSections(result: YearlyReportResult): ReportSection[] {
  return [...result.parashari.sections, ...result.jaimini.sections];
}
