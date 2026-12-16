/**
 * Kundli item API.
 *
 * GET    /api/kundli/[id] — fetch a single kundli
 * PATCH  /api/kundli/[id] — update a single kundli
 * DELETE /api/kundli/[id] — delete a single kundli
 *
 * All handlers require an authenticated caller — either an Auth.js v5
 * cookie session, or (for the Expo mobile app, Task 22) an
 * `Authorization: Bearer <token>` header, resolved by `resolveSession` — and
 * enforce ownership: a kundli that exists but belongs to a different user
 * returns 403 (not 404 — a genuinely missing id returns 404).
 */
import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@/app/generated/prisma/client";

import { geocodePlace } from "@/lib/api";
import { validateKundliInput } from "@/lib/kundli-validation";
import { prisma } from "@/lib/prisma";
import { assertSameOrigin } from "@/lib/same-origin";
import { resolveSession } from "@/lib/resolve-session";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(request: NextRequest, { params }: RouteParams) {
  const session = await resolveSession(request);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const kundli = await prisma.kundli.findUnique({ where: { id }, include: { publicChart: { select: { id: true } } } });

  if (!kundli) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  if (kundli.userId !== session.user.id && session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const { publicChart, ...ownerKundli } = kundli;
  return NextResponse.json({ ...ownerKundli, isPublic: Boolean(publicChart) });
}

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  const crossOrigin = assertSameOrigin(request);
  if (crossOrigin) return crossOrigin;

  const session = await resolveSession(request);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const existing = await prisma.kundli.findUnique({ where: { id }, include: { publicChart: { select: { id: true } } } });

  if (!existing) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  if (existing.userId !== session.user.id && session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const payload = (body ?? {}) as Record<string, unknown>;
  const { valid, errors } = validateKundliInput(payload, { partial: true });
  if (!valid) {
    return NextResponse.json(
      { error: "validation_error", fields: errors },
      { status: 422 },
    );
  }

  const data: {
    name?: string;
    dateOfBirth?: Date;
    timeOfBirth?: string;
    placeOfBirth?: string;
    latitude?: number | null;
    longitude?: number | null;
  } = {};

  if (typeof payload.name === "string") {
    data.name = payload.name.trim();
  }
  if (typeof payload.dateOfBirth === "string") {
    data.dateOfBirth = new Date(payload.dateOfBirth);
  }
  if (typeof payload.timeOfBirth === "string") {
    data.timeOfBirth = payload.timeOfBirth;
  }
  // Client-selected coordinates can change together with a place or on their
  // own. Either kind of coordinate update changes birth data and must revoke
  // an existing public snapshot in the same transaction below.
  const clientLatitude = Number(payload.latitude);
  const clientLongitude = Number(payload.longitude);
  const hasClientCoordinates =
    Number.isFinite(clientLatitude) &&
    Number.isFinite(clientLongitude) &&
    clientLatitude >= -90 &&
    clientLatitude <= 90 &&
    clientLongitude >= -180 &&
    clientLongitude <= 180;
  const clearsCoordinates = payload.latitude === null && payload.longitude === null;
  if (hasClientCoordinates) {
    data.latitude = clientLatitude;
    data.longitude = clientLongitude;
  } else if (clearsCoordinates) {
    data.latitude = null;
    data.longitude = null;
  }

  if (typeof payload.placeOfBirth === "string") {
    const nextPlace = payload.placeOfBirth.trim();
    data.placeOfBirth = nextPlace;
    if (!hasClientCoordinates && !clearsCoordinates && nextPlace !== existing.placeOfBirth) {
      // Only re-geocode when the place actually changed without a selected result.
      const geocoded = await geocodePlace(nextPlace);
      data.latitude = geocoded?.lat ?? null;
      data.longitude = geocoded?.lng ?? null;
    }
  }

  const touchesBirthData =
    data.dateOfBirth !== undefined ||
    data.timeOfBirth !== undefined ||
    data.placeOfBirth !== undefined ||
    data.latitude !== undefined ||
    data.longitude !== undefined;
  if (!touchesBirthData) {
    const kundli = await prisma.kundli.update({ where: { id }, data });
    return NextResponse.json({ ...kundli, unpublished: false });
  }

  const updated = await prisma.$transaction(async (tx) => {
    const kundli = await tx.kundli.update({
      where: { id },
      data: { ...data, publicationGeneration: { increment: 1 } },
    });
    await tx.chartCache.deleteMany({ where: { kundliId: id } });

    // Re-read inside the transaction so a publication racing the edit cannot
    // survive with stale birth data. deleteMany also makes revocation idempotent.
    const current = await tx.publicChart.findUnique({ where: { kundliId: id } });
    let unpublished = false;
    if (current) {
      const removed = await tx.publicChart.deleteMany({ where: { kundliId: id } });
      if (removed.count === 1) {
        await tx.publicChartEvent.create({
          data: { userId: session.user.id!, kundliId: id, action: "AUTO_UNPUBLISH" },
        });
        unpublished = true;
      }
    }
    return { ...kundli, unpublished };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

  return NextResponse.json(updated);
}

export async function DELETE(request: NextRequest, { params }: RouteParams) {
  const crossOrigin = assertSameOrigin(request);
  if (crossOrigin) return crossOrigin;

  const session = await resolveSession(request);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const existing = await prisma.kundli.findUnique({ where: { id }, include: { publicChart: { select: { id: true } } } });

  if (!existing) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  if (existing.userId !== session.user.id && session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  await prisma.kundli.delete({ where: { id } });

  return new NextResponse(null, { status: 204 });
}
