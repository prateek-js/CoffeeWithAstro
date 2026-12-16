import { NextRequest, NextResponse } from "next/server";
import { measureServerOperation } from "@/lib/operation-metrics";
import { prisma } from "@/lib/prisma";
import { resolveResearchAccess } from "@/lib/research-access";

async function handleGET(request: NextRequest) {
  const access = await resolveResearchAccess(request, "count");
  if (!access.ok) return NextResponse.json({ error: access.reason }, { status: access.status });
  const count = await prisma.publicChart.count();
  return NextResponse.json({ count });
}

export async function GET(request: NextRequest) {
  return measureServerOperation("research.browse", "count", () => handleGET(request));
}
