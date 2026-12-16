import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { requireAdminBackendToken } from "@/lib/admin-guard";
import { measureServerOperation } from "@/lib/operation-metrics";
import { prisma } from "@/lib/prisma";

interface RouteParams {
  params: Promise<{ id: string }>;
}

async function handleDELETE(request: NextRequest, { params }: RouteParams) {
  const guard = await requireAdminBackendToken(request);
  if ("error" in guard) return guard.error;
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await params;
  const chart = await prisma.publicChart.findUnique({
    where: { id },
    select: { id: true, kundliId: true },
  });
  if (!chart) return NextResponse.json({ error: "not_found" }, { status: 404 });

  await prisma.$transaction(async (tx) => {
    await tx.kundli.update({
      where: { id: chart.kundliId },
      data: { publicationGeneration: { increment: 1 } },
    });
    const removed = await tx.publicChart.deleteMany({ where: { id } });
    if (removed.count === 1) {
      await tx.publicChartEvent.create({
        data: { userId: session.user.id!, kundliId: chart.kundliId, action: "ADMIN_UNPUBLISH" },
      });
    }
  });
  return new NextResponse(null, { status: 204 });
}

export async function DELETE(request: NextRequest, params: RouteParams) {
  return measureServerOperation("research.admin", "unpublish", () => handleDELETE(request, params));
}
