import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@/app/generated/prisma/client";
import { geocodePlace } from "@/lib/api";
import { getBackendToken } from "@/lib/backend-token";
import { decryptChartPayload } from "@/lib/chart-crypto";
import { prisma } from "@/lib/prisma";
import { measureServerOperation } from "@/lib/operation-metrics";
import { CAPTION_VERSION } from "@/lib/public-chart-caption";
import { resolveCityLevelPlace } from "@/lib/public-chart-place";
import { buildPublicSnapshot, chartLabel, type PublicChartSnapshot } from "@/lib/public-chart";
import { resolveResearchAccess } from "@/lib/research-access";
import { resolveSession } from "@/lib/resolve-session";
import { assertSameOrigin } from "@/lib/same-origin";
import { attachHouseNumbers, type ChartData, type RawChartData } from "@/types/chart";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
const MAX_TRANSACTION_RETRIES = 3;

interface RouteParams {
  params: Promise<{ id: string }>;
}

function prismaCode(error: unknown): string | null {
  if (!error || typeof error !== "object" || !("code" in error)) return null;
  return typeof error.code === "string" ? error.code : null;
}

function accessDenied(access: { status: number; reason: string }) {
  return NextResponse.json({ error: access.reason }, { status: access.status as 401 | 403 });
}

async function persistPublication({
  userId,
  kundliId,
  snapshot,
  expectedGeneration,
}: {
  userId: string;
  kundliId: string;
  snapshot: PublicChartSnapshot;
  expectedGeneration: number;
}): Promise<string | null> {
  for (let attempt = 0; attempt < MAX_TRANSACTION_RETRIES; attempt += 1) {
    try {
      return await prisma.$transaction(async (tx) => {
        const source = await tx.kundli.findUnique({
          where: { id: kundliId },
          select: { publicationGeneration: true },
        });
        if (!source || source.publicationGeneration !== expectedGeneration) return null;
        const existing = await tx.publicChart.findUnique({
          where: { kundliId },
          select: { id: true },
        });
        if (existing) return existing.id;
        const created = await tx.publicChart.create({
          data: {
            kundliId,
            captionVersion: CAPTION_VERSION,
            ...snapshot,
            planets: snapshot.planets as unknown as Prisma.InputJsonValue,
          },
        });
        await tx.publicChartEvent.create({
          data: {
            userId,
            kundliId,
            action: "PUBLISH",
            captionVersion: CAPTION_VERSION,
          },
        });
        return created.id;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      const code = prismaCode(error);
      if (code === "P2002") {
        const current = await prisma.kundli.findUnique({
          where: { id: kundliId },
          select: { publicationGeneration: true },
        });
        if (!current || current.publicationGeneration !== expectedGeneration) return null;
        const existing = await prisma.publicChart.findUnique({
          where: { kundliId },
          select: { id: true },
        });
        if (existing) return existing.id;
      }
      if ((code !== "P2002" && code !== "P2034") || attempt === MAX_TRANSACTION_RETRIES - 1) {
        throw error;
      }
    }
  }
  throw new Error("Publication transaction failed after retries");
}

async function handlePOST(request: NextRequest, { params }: RouteParams) {
  const crossOrigin = assertSameOrigin(request);
  if (crossOrigin) return crossOrigin;
  const access = await resolveResearchAccess(request, "publish");
  if (!access.ok) return accessDenied(access);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  if (!body || typeof body !== "object" || (body as Record<string, unknown>).consent !== true) {
    return NextResponse.json({ error: "consent_required" }, { status: 422 });
  }
  if ((body as Record<string, unknown>).captionVersion !== CAPTION_VERSION) {
    return NextResponse.json({ error: "caption_version_mismatch", currentVersion: CAPTION_VERSION }, { status: 409 });
  }

  const { id } = await params;
  const kundli = await prisma.kundli.findUnique({
    where: { id },
    include: { publicChart: { select: { id: true } } },
  });
  if (!kundli) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (kundli.userId !== access.userId) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  if (kundli.publicChart) {
    return NextResponse.json({ publicChartId: kundli.publicChart.id, label: chartLabel(kundli.publicChart.id) });
  }

  const session = await resolveSession(request);
  const token = await getBackendToken(session);
  if (!token) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  let upstream: Response;
  try {
    upstream = await fetch(`${API_BASE_URL}/chart/${id}?house_system=P`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
  } catch {
    return NextResponse.json({ error: "chart_upstream_unreachable" }, { status: 502 });
  }
  if (!upstream.ok) return NextResponse.json({ error: "chart_unavailable" }, { status: 502 });

  let chart: ChartData;
  try {
    const raw = await decryptChartPayload<RawChartData>(await upstream.arrayBuffer(), id);
    chart = { ...raw, planets: attachHouseNumbers(raw.planets, raw.chalit) };
  } catch {
    return NextResponse.json({ error: "chart_invalid" }, { status: 502 });
  }

  let latitude = kundli.latitude;
  let longitude = kundli.longitude;
  if (latitude === null || longitude === null) {
    const geocoded = await geocodePlace(kundli.placeOfBirth);
    if (!geocoded) return NextResponse.json({ error: "city_resolution_failed" }, { status: 422 });
    latitude = geocoded.lat;
    longitude = geocoded.lng;
  }
  const city = await resolveCityLevelPlace({ latitude, longitude });
  if (!city) return NextResponse.json({ error: "city_resolution_failed" }, { status: 422 });

  let snapshot: PublicChartSnapshot;
  try {
    snapshot = buildPublicSnapshot({ dateOfBirth: kundli.dateOfBirth, placeCity: city.label, chart });
  } catch {
    return NextResponse.json({ error: "chart_incomplete_for_publication" }, { status: 422 });
  }

  try {
    const publicChartId = await persistPublication({
      userId: access.userId,
      kundliId: id,
      snapshot,
      expectedGeneration: kundli.publicationGeneration,
    });
    if (!publicChartId) {
      return NextResponse.json({ error: "publication_source_changed" }, { status: 409 });
    }
    return NextResponse.json({ publicChartId, label: chartLabel(publicChartId) });
  } catch {
    return NextResponse.json({ error: "publication_failed" }, { status: 500 });
  }
}

async function handleDELETE(request: NextRequest, { params }: RouteParams) {
  const crossOrigin = assertSameOrigin(request);
  if (crossOrigin) return crossOrigin;
  const session = await resolveSession(request);
  const userId = session?.user?.id;
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await params;
  const kundli = await prisma.kundli.findUnique({
    where: { id },
    include: { publicChart: { select: { id: true } } },
  });
  if (!kundli) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (kundli.userId !== userId && session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  try {
    await prisma.$transaction(async (tx) => {
      // Every revoke intent advances the generation, even when no row exists:
      // an earlier in-flight publish must not resurrect consent after this point.
      await tx.kundli.update({
        where: { id },
        data: { publicationGeneration: { increment: 1 } },
      });
      if (!kundli.publicChart) return;
      const removed = await tx.publicChart.deleteMany({ where: { id: kundli.publicChart.id } });
      if (removed.count === 1) {
        await tx.publicChartEvent.create({
          data: { userId, kundliId: id, action: "UNPUBLISH" },
        });
      }
    });
  } catch {
    return NextResponse.json({ error: "unpublish_failed" }, { status: 500 });
  }
  return new NextResponse(null, { status: 204 });
}

export async function POST(request: NextRequest, params: RouteParams) {
  return measureServerOperation("research.publication", "publish", () => handlePOST(request, params));
}

export async function DELETE(request: NextRequest, params: RouteParams) {
  return measureServerOperation("research.publication", "unpublish", () => handleDELETE(request, params));
}
