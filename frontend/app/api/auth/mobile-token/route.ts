/**
 * Mobile Google Sign-In token exchange (Task 22).
 *
 * POST /api/auth/mobile-token
 * Body: { idToken: string } — a Google ID token obtained by the Expo
 *       mobile app via `expo-auth-session`'s native Google OAuth flow
 *       (see `mobile/lib/auth.tsx`).
 *
 * The Expo app has no cookie jar and cannot participate in Auth.js's
 * redirect-based OAuth flow the way the web app does (`auth.ts`). Instead
 * it performs its own native Google sign-in and hands this route the
 * resulting Google ID token. This route:
 *
 *   1. Verifies the ID token was really issued by Google for one of this
 *      app's OAuth clients via Google's `tokeninfo` endpoint — the existing
 *      web client (`AUTH_GOOGLE_ID`) or a mobile-only native client
 *      (`AUTH_GOOGLE_IOS_CLIENT_ID`/`AUTH_GOOGLE_ANDROID_CLIENT_ID`; see
 *      `allowedGoogleClientIds`).
 *   2. Finds or creates the same `User` / `Account` / `Subscription` rows
 *      Auth.js's Prisma adapter + `events.signIn` / `createUser` hooks
 *      (`auth.ts`) would create for an equivalent web sign-in, so a
 *      mobile-created account is indistinguishable from a web sign-up, and
 *      a later web sign-in with the same Google account links to the same
 *      row instead of failing with Auth.js's `OAuthAccountNotLinked`.
 *   3. Mints and returns the same short-lived HS256 backend token
 *      `getBackendToken` mints for the web app (`lib/backend-token.ts`),
 *      via `mintBackendTokenForUser`. The mobile app sends this token as
 *      `Authorization: Bearer <token>` on every subsequent API call — both
 *      to this Next.js app's own `/api/kundli*` routes (via
 *      `resolveSession`) and directly to FastAPI, whose `get_current_user`
 *      dependency already verifies this exact token shape unmodified.
 *
 * Returns 400 for a missing/malformed body, 401 if the ID token is
 * missing, invalid, expired, unverified, or was not issued for this app's
 * Google OAuth client.
 *
 * Task 45: the body may additionally set `includeRefreshToken: true` —
 * the mobile app sends this when enabling biometric unlock, to also receive
 * the long-lived refresh token `POST /api/auth/mobile-refresh` later
 * exchanges for fresh access tokens. When omitted, the response is exactly
 * as Task 22 shipped it (no refresh material, unchanged contract).
 */
import { NextRequest, NextResponse } from "next/server";

import { mintBackendTokenForUser, mintRefreshTokenForUser } from "@/lib/backend-token";
import { prisma } from "@/lib/prisma";
import { DEFAULT_SIGNUP_PROFILE } from "@/lib/user-profile";
import { assertSameOrigin } from "@/lib/same-origin";

interface GoogleTokenInfo {
  aud?: string;
  sub?: string;
  email?: string;
  email_verified?: string | boolean;
  name?: string;
  picture?: string;
}

const GOOGLE_TOKENINFO_URL = "https://oauth2.googleapis.com/tokeninfo";

/**
 * Case-insensitive match against `ADMIN_EMAIL`, mirroring `auth.ts`'s
 * `isAdminEmail` so the single-admin bootstrap rule applies identically
 * regardless of whether the admin's first sign-in happens on web or mobile.
 */
function isAdminEmail(email: string | null | undefined): boolean {
  const adminEmail = process.env.ADMIN_EMAIL;
  if (!email || !adminEmail) return false;
  return email.toLowerCase() === adminEmail.toLowerCase();
}

/**
 * Google OAuth client ids this route will accept an ID token's `aud` claim
 * against. `AUTH_GOOGLE_ID` is the existing web client Auth.js uses
 * (`auth.ts`). `AUTH_GOOGLE_IOS_CLIENT_ID`/`AUTH_GOOGLE_ANDROID_CLIENT_ID`
 * are new, mobile-only native client ids (see `mobile/.env.example`) —
 * Google's native (iOS/Android) OAuth clients mint an ID token whose `aud`
 * is that native client's own id, never the web client's, so a single
 * `AUTH_GOOGLE_ID` check (sufficient for the web app) would reject every
 * mobile sign-in. Both are optional so this route degrades gracefully
 * (mobile sign-in simply unavailable) if unset, without touching web's
 * existing `AUTH_GOOGLE_ID`-only behavior.
 */
function allowedGoogleClientIds(): string[] {
  return [
    process.env.AUTH_GOOGLE_ID,
    process.env.AUTH_GOOGLE_IOS_CLIENT_ID,
    process.env.AUTH_GOOGLE_ANDROID_CLIENT_ID,
  ].filter((id): id is string => Boolean(id));
}

async function verifyGoogleIdToken(idToken: string): Promise<GoogleTokenInfo | null> {
  let response: Response;
  try {
    response = await fetch(
      `${GOOGLE_TOKENINFO_URL}?id_token=${encodeURIComponent(idToken)}`,
    );
  } catch {
    return null;
  }
  if (!response.ok) {
    return null;
  }

  const info = (await response.json().catch(() => null)) as GoogleTokenInfo | null;
  if (!info) {
    return null;
  }

  const expectedClientIds = allowedGoogleClientIds();
  if (expectedClientIds.length === 0 || !info.aud || !expectedClientIds.includes(info.aud)) {
    return null;
  }

  const emailVerified = info.email_verified === true || info.email_verified === "true";
  if (!info.email || !emailVerified || !info.sub) {
    return null;
  }

  return info;
}

export async function POST(request: NextRequest) {
  // Defense-in-depth CSRF check (see lib/same-origin.ts). The Expo app
  // sends no Origin header and passes through; a hostile web page POSTing
  // cross-site is rejected.
  const crossOrigin = assertSameOrigin(request);
  if (crossOrigin) return crossOrigin;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const payload = (body as Record<string, unknown> | null) ?? {};
  const idToken = payload.idToken;
  if (typeof idToken !== "string" || idToken.length === 0) {
    return NextResponse.json({ error: "id_token_required" }, { status: 400 });
  }

  // Task 45: when the client asks for refresh material (biometric unlock
  // being enabled for this session), also mint a long-lived refresh token.
  // See `mintRefreshTokenForUser` and `POST /api/auth/mobile-refresh` for
  // the claim shape, why it cannot be replayed as an access token, and the
  // rotation story.
  const includeRefreshToken = payload.includeRefreshToken === true;

  const info = await verifyGoogleIdToken(idToken);
  if (!info?.email || !info.sub) {
    return NextResponse.json({ error: "invalid_id_token" }, { status: 401 });
  }

  const email = info.email.toLowerCase();
  const providerAccountId = info.sub;

  let user = await prisma.user.findUnique({ where: { email } });

  if (!user) {
    user = await prisma.user.create({
      data: {
        email,
        name: info.name ?? null,
        image: info.picture ?? null,
        role: isAdminEmail(email) ? "ADMIN" : "USER",
        // TASK-055: new accounts join with the GENERAL (plain-language)
        // experience, exactly like `auth.ts`'s createUser hook for web
        // sign-ups. The column's DB default remains ASTROLOGER (migration
        // 0019) so pre-profile rows were never backfilled; explicit here
        // because this create names its columns.
        profileType: DEFAULT_SIGNUP_PROFILE,
        emailVerified: new Date(),
      },
    });
  } else if (isAdminEmail(email) && user.role !== "ADMIN") {
    user = await prisma.user.update({
      where: { id: user.id },
      data: { role: "ADMIN" },
    });
  }

  // Link a Google Account row for this user, matching what Auth.js's
  // Prisma adapter would create on a web sign-in, so a later web sign-in
  // with the same Google account finds it instead of erroring with
  // `OAuthAccountNotLinked`.
  await prisma.account.upsert({
    where: {
      provider_providerAccountId: {
        provider: "google",
        providerAccountId,
      },
    },
    create: {
      userId: user.id,
      type: "oauth",
      provider: "google",
      providerAccountId,
    },
    update: {},
  });

  // Mirrors `auth.ts`'s `events.signIn` auto-creation of a FREE-tier
  // subscription row (Task 20) for a first-time signer.
  await prisma.subscription.upsert({
    where: { userId: user.id },
    create: { userId: user.id, tier: "FREE" },
    update: {},
  });

  const token = await mintBackendTokenForUser(user.id, user.role);
  const minted = includeRefreshToken ? await mintRefreshTokenForUser(user.id) : null;
  if (minted) {
    // BUG-005: register the refresh token's jti so `POST /api/auth/mobile-refresh`
    // can enforce single-use, revocable rotation against this row.
    await prisma.refreshToken.create({
      data: { jti: minted.jti, userId: user.id, expiresAt: minted.expiresAt },
    });
  }

  return NextResponse.json({
    token,
    ...(minted ? { refreshToken: minted.token } : {}),
    user: { id: user.id, email: user.email, name: user.name, role: user.role },
  });
}
