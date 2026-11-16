/**
 * Server-side read of the admin-managed consultation cards. Server
 * components only (imports Prisma); client components receive the result
 * as a prop.
 */
import { CONSULTATION_PACKAGES, type ConsultationPackage } from "@/lib/contact-config";
import { prisma } from "@/lib/prisma";

/**
 * Cards in admin-defined order. Falls back to the built-in defaults only
 * when the database call throws; an empty table returns [] so deleting
 * every card really removes them.
 */
export async function loadConsultationPackages(): Promise<ConsultationPackage[]> {
  try {
    const rows = await prisma.consultationPackage.findMany({
      orderBy: { sortOrder: "asc" },
    });
    return rows.map((row, position) => ({
      id: row.id,
      index: String(position + 1).padStart(2, "0"),
      title: row.title,
      priceInr: row.priceInr,
      duration: row.duration,
      scope: row.scope,
      summary: row.summary,
      includes: row.includes,
    }));
  } catch {
    return CONSULTATION_PACKAGES;
  }
}
