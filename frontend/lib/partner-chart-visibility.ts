import type { Prisma } from "@/app/generated/prisma/client";

/** Shared Prisma boundary for legacy Kundli surfaces.
 *
 * Non-READY partner rows are hidden everywhere, including admins. READY rows
 * retain authenticated generic reads/readings, but legacy web/mobile birth
 * edits/deletes and paid-access purchases are reserved for personal charts;
 * partner ingestion owns its replay history and scoped deletion lifecycle.
 */
export const ordinaryKundliVisibility: Prisma.KundliWhereInput = {
  OR: [{ partnerChart: null }, { partnerChart: { status: "READY" } }],
};

export const partnerChartLookup = {
  include: { partnerChart: { select: { status: true } } },
} as const;

type WithPartnerChart = {
  partnerChart?: { status: string } | null;
};

export function visibleOrdinaryKundli<T extends WithPartnerChart>(
  kundli: T | null,
): Omit<T, "partnerChart"> | null {
  if (!kundli || (kundli.partnerChart && kundli.partnerChart.status !== "READY")) {
    return null;
  }
  const { partnerChart: _partnerChart, ...ordinary } = kundli;
  return ordinary;
}

export function legacyMutableKundli<T extends WithPartnerChart>(
  kundli: T | null,
): Omit<T, "partnerChart"> | null {
  if (!kundli || kundli.partnerChart) return null;
  const { partnerChart: _partnerChart, ...ordinary } = kundli;
  return ordinary;
}
