/**
 * Environment configuration (Task 22).
 *
 * All values are read from `EXPO_PUBLIC_*` env vars — the only prefix Expo
 * inlines into the JS bundle at build time (see `mobile/.env.example`).
 * Sensible localhost defaults are provided so `npx expo start` works out of
 * the box against the same local dev stack the web app's `.env.example`
 * assumes (`frontend` on :3000, `backend` on :8000).
 */

/** Base URL of the Next.js web app — used for the mobile-token exchange and kundli CRUD (`/api/kundli*`). */
export const WEB_API_URL = process.env.EXPO_PUBLIC_WEB_API_URL ?? "http://localhost:3000";

/**
 * Base URL of the FastAPI backend — used for chart data, called *directly*
 * from the device (no Next.js proxy in the loop for this call). See
 * `mobile/lib/api.ts`'s `fetchChart` doc comment for the ownership-check
 * gap this inherits.
 */
export const FASTAPI_URL = process.env.EXPO_PUBLIC_FASTAPI_URL ?? "http://localhost:8000";

/**
 * Native Google OAuth client ids (Task 22). These are *not* the same client
 * as the web app's `AUTH_GOOGLE_ID` — Google issues a separate client id per
 * platform for native (non-browser-redirect) sign-in, and the ID token's
 * `aud` claim is always that native client's id. `POST /api/auth/mobile-token`
 * (`frontend/app/api/auth/mobile-token/route.ts`) is configured with the
 * matching `AUTH_GOOGLE_IOS_CLIENT_ID`/`AUTH_GOOGLE_ANDROID_CLIENT_ID` server
 * env vars to accept these audiences.
 */
export const GOOGLE_IOS_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
export const GOOGLE_ANDROID_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID;
/** Used only when running via `expo start --web` during development. */
export const GOOGLE_WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;

/** plan.md Task 20's free-tier kundli cap, mirrored here only for the upgrade-prompt copy — the server remains the source of truth (`app/api/kundli/route.ts`'s `kundli_limit_reached` 403). */
export const FREE_TIER_KUNDLI_LIMIT = 5;

/**
 * plan.md Task 23's AI-assistant free-question quota ("after 10 messages,
 * an upgrade/token purchase prompt is shown"). Unlike `FREE_TIER_KUNDLI_LIMIT`
 * above, there is no backend endpoint yet that enforces or tracks this
 * threshold (Tasks 30/31) — the mobile AI chat screen
 * (`app/(tabs)/kundlis/[id]/ai-chat.tsx`) applies it entirely client-side as
 * a UI-only placeholder simulation.
 */
export const FREE_AI_QUESTION_LIMIT = 10;
