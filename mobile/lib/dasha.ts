import type { DashaNode } from "@/types/chart";

export const DASHA_LEVEL_NAMES = [
  "Mahadasha",
  "Antardasha",
  "Pratyantardasha",
  "Sukshmadasha",
  "Pranadasha",
] as const;

export const DASHA_PLANET_SYMBOLS: Record<string, string> = {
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

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Child periods of a node, whichever nesting level it sits at. */
export function getSubPeriods(node: DashaNode): DashaNode[] {
  return node.antardashas?.length
    ? node.antardashas
    : node.pratyantars?.length
      ? node.pratyantars
      : node.suksmas?.length
        ? node.suksmas
        : (node.pranas ?? []);
}

export function formatDashaDate(iso: string): string {
  const [y, m, d] = (iso ?? "").slice(0, 10).split("-").map(Number);
  if (!y || !m || !d || m < 1 || m > 12) return iso ?? "";
  return `${MONTHS[m - 1]} ${d}, ${y}`;
}

function dayNumber(iso: string): number {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

export function formatDashaDuration(startIso: string, endIso: string): string {
  const totalDays = dayNumber(endIso) - dayNumber(startIso);
  if (!Number.isFinite(totalDays) || totalDays <= 0) return "";
  if (totalDays >= 365) {
    const years = +(totalDays / 365.25).toFixed(1);
    return years % 1 === 0 ? `${years.toFixed(0)} yrs` : `${years} yrs`;
  }
  if (totalDays >= 30) {
    const months = +(totalDays / 30.4).toFixed(1);
    return months % 1 === 0 ? `${months.toFixed(0)} mos` : `${months} mos`;
  }
  return `${totalDays} days`;
}

export function localTodayIso(now: Date = new Date()): string {
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
}

/** Local calendar date within [start, end); the end date is the next period's first day. */
export function isDashaActive(startIso: string, endIso: string, today: string = localTodayIso()): boolean {
  if (!startIso || !endIso) return false;
  return today >= startIso.slice(0, 10) && today < endIso.slice(0, 10);
}
