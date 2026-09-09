/**
 * Mobile refresh-token exchange (Task 45 — biometric login).
 *
 * POST /api/auth/mobile-refresh
 * Body: { refreshToken: string } — the long-lived refresh token previously
 * returned by `POST /api/auth/mobile-token` when biometric unlock was
 * enabled, stored by the Expo app in `expo-secure-store`.
 *
 * Task 22's `mobile-token` route mints only a 5-minute access token, so a
 * persisted session is dead the next launch — which is why Task 22's
 * restore path treats an expired token as "signed out". Task 45's biometric
 * unlock needs to re-mint a fresh access token after a biometric prompt,
 * which requires actual refresh material: `mobile-token` (when
 * biometrics are being enabled) also returns a 30-day refresh token
 * (`mintRefreshTokenForUser`, `frontend/lib/backend-token.ts`), and this
 * route exchanges it for a new access token + a rotated refresh token.
 *
 * Verification: `jose.jwtVerify` against the shared `AUTH_SECRET`
 * (HS256) — the same shared-secret trust the backend token itself relies
 * on (`resolve-session.ts`). The token must also carry `typ: "mobile-refresh"`:
 *
 *   - It deliberately has **no `role` claim**, so
 *     `backend/app/auth.py::get_current_user` and `resolveSession`'s bearer
 *     fallback both reject it — a refresh token is useless as an access
 *     token and can never call an API directly.
 *   - Requiring the explicit `typ` marker means a minted *access* token
 *     (which has `role` but no `typ`) cannot be replayed here either.
 *
 * On success the user's **current** role is re-read from the database (so
 * role changes/deletions between refreshes take effect immediately instead
 * of being frozen into the original sign-in response), and both a fresh
 * 5-minute access token and a rotated 30-day refresh token are returned.
 *
 * Rotation (BUG-005): every refresh token's `jti` is registered in the
 * `refresh_tokens` table when minted. Exchange first conditionally revokes
 * the presented token's row (`updateMany` targeting only the not-yet-
 * revoked row — atomic at the row level, so exactly one of two concurrent
 * refreshes with the same token wins). A 0 count means the token was
 * already rotated (replay), or was never registered — both fail with 401
 * and no side effects; rotation is therefore single-use and
 * server-revocable, replacing the old stateless best-effort model. Expired
 * rows are opportunistically pruned to bound table growth.
 *
 * Returns 400 for a missing/malformed body, 401 for an invalid, expired,
 * tampered, wrong-type, or wrong-audience token, a replayed (already
 * rotated) token, or a user that no longer exists in the database (deleted
 * account → refresh fails closed).
 */
import { jwtVerify } from "jose";
import { NextRequest, NextResponse } from "next/server";

import { mintBackendTokenForUser, mintRefreshTokenForUser } from "@/lib/backend-token";
import { prisma } from "@/lib/prisma";
import { assertSameOrigin } from "@/lib/same-origin";

const JWT_ALGORITHM = "HS256";
const REFRESH_TOKEN_TYPE = "mobile-refresh";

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

  const refreshToken = (body as Record<string, unknown> | null)?.refreshToken;
  if (typeof refreshToken !== "string" || refreshToken.length === 0) {
    return NextResponse.json({ error: "refresh_token_required" }, { status: 400 });
  }

  const secret = process.env.AUTH_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "server_not_configured" }, { status: 500 });
  }

  let userId: string;
  let jti: string;
  try {
    const { payload } = await jwtVerify(refreshToken, new TextEncoder().encode(secret), {
      algorithms: [JWT_ALGORITHM],
    });
    if (
      payload.typ !== REFRESH_TOKEN_TYPE ||
      typeof payload.sub !== "string" ||
      !payload.sub ||
      typeof payload.jti !== "string" ||
      !payload.jti
    ) {
      return NextResponse.json({ error: "invalid_refresh_token" }, { status: 401 });
    }
    userId = payload.sub;
    jti = payload.jti;
  } catch {
    return NextResponse.json({ error: "invalid_refresh_token" }, { status: 401 });
  }

  // Re-read the CURRENT role (and confirm the user still exists) at refresh
  // time rather than trusting a role frozen at original sign-in 30 days ago.
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    return NextResponse.json({ error: "invalid_refresh_token" }, { status: 401 });
  }

  // BUG-005 single-use rotation: revoke the presented token's row FIRST
  // (updateMany targeting only the not-yet-revoked row — row-level atomic,
  // so concurrent replays of the same token are decided by exactly one
  // winner). 0 rows = already rotated or never registered → replay, fail
  // closed with no side effects. Only then mint + register the
  // replacement. (Tokens minted before BUG-005 have no row; they fail
  // here too, falling back to Google re-auth.)
  const now = new Date();
  const { count } = await prisma.refreshToken.updateMany({
    where: { jti, revokedAt: null },
    data: { revokedAt: now },
  });
  if (count === 0) {
    return NextResponse.json({ error: "invalid_refresh_token" }, { status: 401 });
  }

  // Opportunistic pruning so the table doesn't grow unboundedly.
  await prisma.refreshToken.deleteMany({ where: { expiresAt: { lt: now } } });

  const minted = await mintRefreshTokenForUser(user.id);
  await prisma.refreshToken.create({
    data: { jti: minted.jti, userId: user.id, expiresAt: minted.expiresAt },
  });

  const token = await mintBackendTokenForUser(user.id, user.role);

  return NextResponse.json({
    token,
    refreshToken: minted.token,
    user: { id: user.id, email: user.email, name: user.name, role: user.role },
  });
}
