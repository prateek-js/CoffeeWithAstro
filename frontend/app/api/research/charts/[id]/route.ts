import { NextRequest, NextResponse } from "next/server";
import { measureServerOperation } from "@/lib/operation-metrics";
import { prisma } from "@/lib/prisma";
import { resolveResearchAccess } from "@/lib/research-access";
import { toResearchDetailItem } from "@/lib/research-dto";
import { consumeResearchView } from "@/lib/research-quota";

interface RouteParams {
  params: Promise<{ id: string }>;
}

async function handleGET(request: NextRequest, { params }: RouteParams) {
  const access = await resolveResearchAccess(request, "browse");
  if (!access.ok) return NextResponse.json({ error: access.reason }, { status: access.status });
  const { id } = await params;
  const chart = await prisma.publicChart.findUnique({
    where: { id },
    include: { kundli: { select: { userId: true } } },
  });
  if (!chart) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const consumed = await consumeResearchView({ userId: access.userId, kind: "detail", publicChartId: id });
  if (consumed === "rate_limited") {
    return NextResponse.json({ error: "daily_research_limit_reached" }, { status: 429 });
  }
  return NextResponse.json(toResearchDetailItem(chart, access.userId));
}

export async function GET(request: NextRequest, params: RouteParams) {
  return measureServerOperation("research.browse", "detail", () => handleGET(request, params));
}
