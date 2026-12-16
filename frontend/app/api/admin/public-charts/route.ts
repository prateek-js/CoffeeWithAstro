import { NextRequest, NextResponse } from "next/server";
import { requireAdminBackendToken } from "@/lib/admin-guard";
import { measureServerOperation } from "@/lib/operation-metrics";
import { prisma } from "@/lib/prisma";
import { chartLabel } from "@/lib/public-chart";

async function handleGET(_request: NextRequest) {
  const guard = await requireAdminBackendToken();
  if ("error" in guard) return guard.error;
  const [count, items, events] = await Promise.all([
    prisma.publicChart.count(),
    prisma.publicChart.findMany({
      orderBy: { publishedAt: "desc" },
      take: 100,
      select: { id: true, publishedAt: true, captionVersion: true },
    }),
    prisma.publicChartEvent.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
      select: { action: true, userId: true, kundliId: true, captionVersion: true, createdAt: true },
    }),
  ]);
  return NextResponse.json({
    count,
    items: items.map((item) => ({ ...item, label: chartLabel(item.id) })),
    events,
  });
}

export async function GET(request: NextRequest) {
  return measureServerOperation("research.admin", "list", () => handleGET(request));
}
