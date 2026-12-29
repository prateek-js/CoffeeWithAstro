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

import { geocodePlace } from "@/lib/api";
import { validateKundliInput } from "@/lib/kundli-validation";
import { legacyMutableKundli, partnerChartLookup, visibleOrdinaryKundli } from "@/lib/partner-chart-visibility";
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
  const stored = await prisma.kundli.findUnique({ where: { id }, ...partnerChartLookup });
  const kundli = visibleOrdinaryKundli(stored);

  if (!kundli) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  if (kundli.userId !== session.user.id && session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  return NextResponse.json(kundli);
}

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  const crossOrigin = assertSameOrigin(request);
  if (crossOrigin) return crossOrigin;

  const session = await resolveSession(request);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const existing = legacyMutableKundli(
    await prisma.kundli.findUnique({ where: { id }, ...partnerChartLookup }),
  );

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
  if (typeof payload.placeOfBirth === "string") {
    const nextPlace = payload.placeOfBirth.trim();
    data.placeOfBirth = nextPlace;

    // Client-supplied coordinates from the location autocomplete win over
    // re-geocoding: the user picked a specific Nominatim result, and the
    // chart should anchor to exactly that place. Strictly validated.
    const clientLatitude = Number(payload.latitude);
    const clientLongitude = Number(payload.longitude);
    const hasClientCoordinates =
      Number.isFinite(clientLatitude) &&
      Number.isFinite(clientLongitude) &&
      clientLatitude >= -90 &&
      clientLatitude <= 90 &&
      clientLongitude >= -180 &&
      clientLongitude <= 180;

    if (hasClientCoordinates) {
      data.latitude = clientLatitude;
      data.longitude = clientLongitude;
    } else if (nextPlace !== existing.placeOfBirth) {
      // Only re-geocode when the place actually changed, to avoid an
      // unnecessary Nominatim call (and its rate limit) on every edit.
      const geocoded = await geocodePlace(nextPlace);
      data.latitude = geocoded?.lat ?? null;
      data.longitude = geocoded?.lng ?? null;
    }
  }

  const kundli = await prisma.kundli.update({ where: { id }, data });

  // Birth-data changes (date/time/place) invalidate every cached chart for
  // this kundli — the backend's chart_cache is keyed by (kundli, house
  // system, cache date) with no knowledge of the kundli's current values.
  const touchesBirthData =
    data.dateOfBirth !== undefined ||
    data.timeOfBirth !== undefined ||
    data.placeOfBirth !== undefined ||
    data.latitude !== undefined ||
    data.longitude !== undefined;
  if (touchesBirthData) {
    await prisma.chartCache.deleteMany({ where: { kundliId: id } });
  }

  return NextResponse.json(kundli);
}

export async function DELETE(request: NextRequest, { params }: RouteParams) {
  const crossOrigin = assertSameOrigin(request);
  if (crossOrigin) return crossOrigin;

  const session = await resolveSession(request);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const existing = legacyMutableKundli(
    await prisma.kundli.findUnique({ where: { id }, ...partnerChartLookup }),
  );

  if (!existing) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  if (existing.userId !== session.user.id && session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  await prisma.kundli.delete({ where: { id } });

  return new NextResponse(null, { status: 204 });
}
