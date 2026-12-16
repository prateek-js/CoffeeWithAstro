import { Prisma } from "@/app/generated/prisma/client";
import { prisma } from "@/lib/prisma";

export const RESEARCH_DAILY_DETAIL_CAP = 200;
export const RESEARCH_DAILY_LIST_CAP = 300;
const MAX_RETRIES = 3;

function isSerializationConflict(error: unknown): boolean {
  return Boolean(error && typeof error === "object" && "code" in error && error.code === "P2034");
}

export async function consumeResearchView({
  userId,
  kind,
  publicChartId,
  now = new Date(),
}: {
  userId: string;
  kind: "list" | "detail";
  publicChartId?: string;
  now?: Date;
}): Promise<"ok" | "rate_limited"> {
  const cap = kind === "detail" ? RESEARCH_DAILY_DETAIL_CAP : RESEARCH_DAILY_LIST_CAP;
  const startOfUtcDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

  for (let attempt = 0; attempt < MAX_RETRIES; attempt += 1) {
    try {
      return await prisma.$transaction(async (tx) => {
        const used = await tx.researchViewLog.count({
          where: { userId, kind, createdAt: { gte: startOfUtcDay } },
        });
        if (used >= cap) return "rate_limited" as const;
        await tx.researchViewLog.create({
          data: { userId, kind, publicChartId: publicChartId ?? null },
        });
        return "ok" as const;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (!isSerializationConflict(error) || attempt === MAX_RETRIES - 1) throw error;
    }
  }
  throw new Error("Research quota transaction failed after retries");
}
