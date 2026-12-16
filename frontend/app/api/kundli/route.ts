/**
 * Kundli collection API.
 *
 * GET  /api/kundli — list kundlis belonging to the authenticated user
 * POST /api/kundli — create a kundli owned by the authenticated user;
 *                     free-tier callers are capped at the admin-configured
 *                     `maxFreeKundlis` setting (plan.md Task 20; made
 *                     admin-configurable in Task E).
 *
 * Both handlers require an authenticated caller — either an Auth.js v5
 * cookie session, or (for the Expo mobile app, Task 22) an
 * `Authorization: Bearer <token>` header carrying the short-lived backend
 * token minted by `POST /api/auth/mobile-token`. See `resolveSession` for
 * how the two are reconciled.
 */
import { NextRequest, NextResponse } from "next/server";

import { Prisma } from "@/app/generated/prisma/client";
import { getMaxFreeKundlis } from "@/lib/app-settings";
import { geocodePlace } from "@/lib/api";
import { validateKundliInput } from "@/lib/kundli-validation";
import { prisma } from "@/lib/prisma";
import { assertSameOrigin } from "@/lib/same-origin";
import { resolveSession } from "@/lib/resolve-session";

/**
 * Postgres error code Prisma surfaces (as `PrismaClientKnownRequestError`
 * with code `P2034`) when a `Serializable` transaction is aborted because it
 * would have violated serializability against a concurrent transaction —
 * i.e. the two-request race this limit check guards against. Retrying re-
 * runs the count check against the now-committed state of the other
 * transaction, so the retry sees an accurate count.
 */
const MAX_LIMIT_CHECK_RETRIES = 3;

function isSerializationFailure(error: unknown): boolean {
  return isPrismaErrorCode(error, "P2034");
}

function isPrismaErrorCode(value: unknown, code: string): boolean {
  return Boolean(value && typeof value === "object" && "code" in value && value.code === code) ||
    (value instanceof Prisma.PrismaClientKnownRequestError && value.code === code);
}

export async function GET(request: NextRequest) {
  const session = await resolveSession(request);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const kundlis = await prisma.kundli.findMany({
    where: { userId: session.user.id },
    include: { publicChart: { select: { id: true } } },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json(kundlis.map(({ publicChart, ...kundli }) => ({
    ...kundli,
    isPublic: Boolean(publicChart),
  })));
}

export async function POST(request: NextRequest) {
  const crossOrigin = assertSameOrigin(request);
  if (crossOrigin) return crossOrigin;

  const session = await resolveSession(request);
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
  const operationKey = payload.operationKey === undefined ? null : payload.operationKey;
  if (operationKey !== null && (typeof operationKey !== "string" ||
      !/^[A-Za-z0-9_-]{1,80}$/.test(operationKey))) {
    return NextResponse.json({ error: "validation_error", fields: { operationKey: "Invalid save operation key." } }, { status: 422 });
  }
  if (operationKey !== null) {
    const committed = await prisma.kundli.findUnique({
      where: { userId_momentOperationKey: { userId: session.user.id, momentOperationKey: operationKey } },
    });
    if (committed) return NextResponse.json(committed);
  }

  // Optional client-supplied coordinates from the location autocomplete
  // (the user picked a specific Nominatim result). Honoring them keeps the
  // chart anchored to the exact place the user selected rather than
  // whatever a server-side re-geocode of the display label happens to
  // return. Strictly validated — non-finite numbers are ignored and fall
  // back to server-side geocoding below.
  const clientLatitude = Number(payload.latitude);
  const clientLongitude = Number(payload.longitude);
  const hasClientCoordinates =
    Number.isFinite(clientLatitude) &&
    Number.isFinite(clientLongitude) &&
    clientLatitude >= -90 &&
    clientLatitude <= 90 &&
    clientLongitude >= -180 &&
    clientLongitude <= 180;

  // Free-tier kundli limit (plan.md Task 20; admin-configurable via Task E's
  // AppSettings.maxFreeKundlis — see /admin/settings). A missing Subscription
  // row (e.g. a user who signed in before this feature existed, or a race
  // with the signIn-time auto-creation below) is treated as FREE, matching
  // the backend's `subscription_service.get_subscription_tier` default —
  // premium users are exempt entirely.
  const subscription = await prisma.subscription.findUnique({
    where: { userId: session.user.id },
  });
  const isAdmin = session.user.role === "ADMIN";
  const tier = isAdmin ? "PREMIUM" : (subscription?.tier ?? "FREE");

  // Read once per request and share between the pre-check and the
  // transaction re-check below — both must see the same number.
  const maxFreeKundlis = tier !== "PREMIUM" ? await getMaxFreeKundlis() : 0;

  // Cheap, non-atomic pre-check: skip geocoding (an external network call)
  // and the transaction below entirely for the common case of a free-tier
  // caller who is already at/over the limit before this request. This is
  // purely a fast-path optimization — it is *not* what enforces the limit
  // (see the atomic recheck inside the transaction below) and is safe to
  // race, since a caller who slips past it still gets the authoritative,
  // race-safe check a few lines down.
  if (tier !== "PREMIUM") {
    const precheckCount = await prisma.kundli.count({
      where: { userId: session.user.id },
    });
    if (precheckCount >= maxFreeKundlis) {
      return NextResponse.json(
        { error: "kundli_limit_reached", limit: maxFreeKundlis },
        { status: 403 },
      );
    }
  }

  // Best-effort geocoding — a failure here (Nominatim unreachable, no
  // results) must not block kundli creation. See `geocodePlace`. Done
  // *before* the limit-check transaction below so a slow/unreachable
  // geocoder never holds that transaction open. Skipped entirely when the
  // client supplied autocomplete coordinates for the picked place.
  const geocoded = hasClientCoordinates
    ? null
    : await geocodePlace(placeOfBirth);

  // Authoritative, race-safe limit check: the count-check-create sequence
  // below runs inside a single Serializable transaction so the limit is
  // enforced atomically. Two concurrent POST requests from the same
  // free-tier user (e.g. a double-click or retry, both landing at 4
  // existing kundlis after the pre-check above) cannot both observe
  // `count === 4` and both insert here. Postgres's SERIALIZABLE isolation
  // detects that outcome as a serialization anomaly and aborts one of the
  // two transactions with error code P2034; that transaction is retried
  // here, at which point it re-reads the count against the now-committed
  // insert from the other request and correctly hits the limit. This is a
  // real guarantee from Postgres's isolation level, not a "make it less
  // likely" mitigation — unlike the pre-check above, or the pre-fix
  // count()-then-create() sequence this replaces, which had no such
  // guarantee at all.
  let kundli = null;
  for (let attempt = 0; ; attempt += 1) {
    try {
      kundli = await prisma.$transaction(
        async (tx) => {
          if (tier !== "PREMIUM") {
            const kundliCount = await tx.kundli.count({
              where: { userId: session.user.id! },
            });
            if (kundliCount >= maxFreeKundlis) {
              return null;
            }
          }

          return tx.kundli.create({
            data: {
              userId: session.user.id!,
              name,
              dateOfBirth: new Date(dateOfBirth),
              timeOfBirth,
              placeOfBirth,
              latitude: hasClientCoordinates
                ? clientLatitude
                : (geocoded?.lat ?? null),
              longitude: hasClientCoordinates
                ? clientLongitude
                : (geocoded?.lng ?? null),
              ...(operationKey ? { momentOperationKey: operationKey } : {}),
            },
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
      break;
    } catch (error) {
      if (operationKey && isPrismaErrorCode(error, "P2002")) {
        const committed = await prisma.kundli.findUnique({
          where: { userId_momentOperationKey: { userId: session.user.id, momentOperationKey: operationKey } },
        });
        if (committed) return NextResponse.json(committed);
        if (attempt < MAX_LIMIT_CHECK_RETRIES) continue;
      }
      if (isSerializationFailure(error) && attempt < MAX_LIMIT_CHECK_RETRIES) {
        continue;
      }
      throw error;
    }
  }

  if (kundli === null) {
    return NextResponse.json(
      { error: "kundli_limit_reached", limit: maxFreeKundlis },
      { status: 403 },
    );
  }

  return NextResponse.json(kundli, { status: 201 });
}
