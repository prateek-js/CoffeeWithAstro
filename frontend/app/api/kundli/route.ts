/**
 * Kundli collection API.
 *
 * GET  /api/kundli — list kundlis belonging to the authenticated user
 * POST /api/kundli — create a kundli owned by the authenticated user
 *
 * Both handlers require an authenticated session via Auth.js v5's `auth()`.
 */
import { NextRequest, NextResponse } from "next/server";

import { auth } from "@/auth";
import { geocodePlace } from "@/lib/api";
import { validateKundliInput } from "@/lib/kundli-validation";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const kundlis = await prisma.kundli.findMany({
    where: { userId: session.user.id },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json(kundlis);
}

export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const payload = (body ?? {}) as Record<string, unknown>;
  const { valid, errors } = validateKundliInput(payload);
  if (!valid) {
    return NextResponse.json(
      { error: "validation_error", fields: errors },
      { status: 422 },
    );
  }

  const name = (payload.name as string).trim();
  const dateOfBirth = payload.dateOfBirth as string;
  const timeOfBirth = payload.timeOfBirth as string;
  const placeOfBirth = (payload.placeOfBirth as string).trim();

  // Best-effort geocoding — a failure here (Nominatim unreachable, no
  // results) must not block kundli creation. See `geocodePlace`.
  const geocoded = await geocodePlace(placeOfBirth);

  const kundli = await prisma.kundli.create({
    data: {
      userId: session.user.id,
      name,
      dateOfBirth: new Date(dateOfBirth),
      timeOfBirth,
      placeOfBirth,
      latitude: geocoded?.lat ?? null,
      longitude: geocoded?.lng ?? null,
    },
  });

  return NextResponse.json(kundli, { status: 201 });
}
