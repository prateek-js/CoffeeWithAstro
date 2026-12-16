import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@/app/generated/prisma/client";
import { measureServerOperation } from "@/lib/operation-metrics";
import { prisma } from "@/lib/prisma";
import { resolveResearchAccess } from "@/lib/research-access";
import { toResearchListItem } from "@/lib/research-dto";
import { parseResearchQuery } from "@/lib/research-query";
import { consumeResearchView } from "@/lib/research-quota";

async function handleGET(request: NextRequest) {
  const access = await resolveResearchAccess(request, "browse");
  if (!access.ok) return NextResponse.json({ error: access.reason }, { status: access.status });
  const query = parseResearchQuery(request.nextUrl.searchParams);
  if ("error" in query) return NextResponse.json({ error: query.error }, { status: 400 });

  const where: Prisma.PublicChartWhereInput = {};
  if (query.filters.ascSign !== undefined) where.ascSignIndex = query.filters.ascSign;
  if (query.filters.moonSign !== undefined) where.moonSignIndex = query.filters.moonSign;
  if (query.filters.moonNakshatra !== undefined) where.moonNakshatraIndex = query.filters.moonNakshatra;
  if (query.filters.dashaLord !== undefined) where.birthMahadashaLord = query.filters.dashaLord;
  if (query.filters.placements) {
    where.placementKeys = {
      hasEvery: query.filters.placements.map((placement) =>
        `${placement.planet}:${placement.sign !== undefined ? "sign" : "house"}:${placement.sign ?? placement.house}`),
    };
  }

  const rows = await prisma.publicChart.findMany({
    where,
    orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
    take: query.limit + 1,
    ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
    include: { kundli: { select: { userId: true } } },
  });
  const consumed = await consumeResearchView({ userId: access.userId, kind: "list" });
  if (consumed === "rate_limited") {
    return NextResponse.json({ error: "daily_research_limit_reached" }, { status: 429 });
  }

  const hasMore = rows.length > query.limit;
  const visible = hasMore ? rows.slice(0, query.limit) : rows;
  return NextResponse.json({
    items: visible.map((row) => toResearchListItem(row, access.userId)),
    nextCursor: hasMore && visible.length > 0 ? visible[visible.length - 1].id : null,
  });
}

export async function GET(request: NextRequest) {
  return measureServerOperation("research.browse", "list", () => handleGET(request));
}
