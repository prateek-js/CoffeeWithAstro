import type { NextAuthConfig } from "next-auth";

import { decode, encode } from "@/lib/jwt";

/**
 * Edge-safe Auth.js config.
 *
 * This config intentionally excludes the Prisma adapter and OAuth provider
 * secrets — it is consumed by `middleware.ts`, which runs on every matched
 * request and must stay free of Node-only dependencies (the Prisma driver
 * adapter uses `pg`, which is not Edge-runtime compatible). It only needs to
 * decode/refresh the already-issued session JWT and shape the session
 * object; the full config (providers + Prisma adapter + admin-seeding logic)
 * lives in `auth.ts` and is used by the `[...nextauth]` route handler and by
 * server-side `auth()` calls in Server Components.
 *
 * `jwt: { encode, decode }` overrides Auth.js's default encrypted-JWE
 * session token with a plain HS256-signed JWS — see `lib/jwt.ts` for why
 * (Task 11's FastAPI JWT verification needs a token format decodable with a
 * standard HMAC-SHA256 JWT library via the shared `AUTH_SECRET`).
 */
export const authConfig: NextAuthConfig = {
  session: { strategy: "jwt" },
  jwt: { encode, decode },
  pages: {
    signIn: "/signin",
  },
  providers: [],
  callbacks: {
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.sub ?? "";
        session.user.role = token.role ?? "USER";
      }
      return session;
    },
  },
};
