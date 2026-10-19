import type {
  DhaiyaWindow,
  SadeSatiCycle,
  SaturnPeriods,
  SaturnPhase,
} from "@/types/chart";

export type PeriodState = "past" | "current" | "upcoming";

/** Local calendar date as `YYYY-MM-DD` (the dates in the payload are plain ISO dates). */
export function todayIso(now: Date = new Date()): string {
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
}

/** `end` is exclusive: it is the day Saturn has already left. */
export function periodState(start: string, end: string, today: string): PeriodState {
  if (today < start) return "upcoming";
  if (today >= end) return "past";
  return "current";
}

export interface SaturnStatus {
  status: "sade_sati" | "dhaiya" | "neutral";
  phase: SaturnPhase | null;
  cycle: SadeSatiCycle | null;
  /** Whole days until the active window ends; null when neutral. */
  daysRemaining: number | null;
  /** 0-100 through the active Sade Sati cycle; null unless in Sade Sati. */
  cycleProgress: number | null;
  /** The next window that has not started yet (null if none within the horizon). */
  next: { kind: "sade_sati" | "dhaiya"; label: string; start: string } | null;
}

function dayNumber(iso: string): number {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

export function summarizeSaturn(periods: SaturnPeriods, today: string): SaturnStatus {
  let status: SaturnStatus["status"] = "neutral";
  let phase: SaturnPhase | null = null;
  let cycle: SadeSatiCycle | null = null;
  let windowEnd: string | null = null;

  for (const c of periods.sade_sati) {
    const hit = c.phases.find((p) => periodState(p.start_date, p.end_date, today) === "current");
    if (hit) {
      status = "sade_sati";
      phase = hit;
      cycle = c;
      windowEnd = c.end_date;
      break;
    }
    // Between pieces of one cycle (Saturn briefly back in a neutral sign) is still the cycle.
    if (periodState(c.start_date, c.end_date, today) === "current") {
      status = "sade_sati";
      cycle = c;
      phase =
        [...c.phases].reverse().find((p) => p.start_date <= today) ?? c.phases[0] ?? null;
      windowEnd = c.end_date;
      break;
    }
  }

  if (status === "neutral") {
    const hit = periods.dhaiya.find(
      (d) => periodState(d.start_date, d.end_date, today) === "current",
    );
    if (hit) {
      status = "dhaiya";
      phase = hit;
      windowEnd = hit.end_date;
    }
  }

  const candidates: { kind: "sade_sati" | "dhaiya"; label: string; start: string }[] = [
    ...periods.sade_sati
      .filter((c) => c.start_date > today)
      .map((c) => ({ kind: "sade_sati" as const, label: "Sade Sati", start: c.start_date })),
    ...periods.dhaiya
      .filter((d) => d.start_date > today)
      .map((d) => ({
        kind: "dhaiya" as const,
        label: d.phase_key === "dhaiya_4th" ? "Ardh-Ashtama Shani" : "Ashtama Shani",
        start: d.start_date,
      })),
  ].sort((a, b) => (a.start < b.start ? -1 : 1));

  let cycleProgress: number | null = null;
  if (status === "sade_sati" && cycle) {
    const span = dayNumber(cycle.end_date) - dayNumber(cycle.start_date);
    const done = dayNumber(today) - dayNumber(cycle.start_date);
    cycleProgress = span > 0 ? Math.min(100, Math.max(0, Math.round((done / span) * 100))) : 0;
  }

  return {
    status,
    phase,
    cycle,
    daysRemaining: windowEnd ? dayNumber(windowEnd) - dayNumber(today) : null,
    cycleProgress,
    next: candidates[0] ?? null,
  };
}

export function dhaiyaTitle(w: Pick<DhaiyaWindow, "phase_key">): string {
  return w.phase_key === "dhaiya_4th"
    ? "Ardh-Ashtama Shani (4th from Moon)"
    : "Ashtama Shani (8th from Moon)";
}

/** "2 yrs 3 mos" / "5 mos" / "12 days" for a number of days. */
export function formatSpan(days: number): string {
  if (days < 0) return "";
  if (days < 45) return `${days} day${days === 1 ? "" : "s"}`;
  const months = Math.round(days / 30.44);
  if (months < 24) return `${months} mo${months === 1 ? "" : "s"}`;
  const years = Math.floor(months / 12);
  const rem = months % 12;
  return rem ? `${years} yrs ${rem} mos` : `${years} yrs`;
}
