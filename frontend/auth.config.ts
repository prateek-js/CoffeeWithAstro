import type { NextAuthConfig } from "next-auth";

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
 */
export const authConfig: NextAuthConfig = {
  secret:
    process.env.AUTH_SECRET ||
    process.env.NEXTAUTH_SECRET ||
    "coffeewithastro-jwt-auth-secret-32-chars-minimum-length",
  trustHost: true,
  session: { strategy: "jwt" },
  pages: {
    signIn: "/signin",
  },
  providers: [],
  callbacks: {
    async session({ session, token }) {
      session.integrationDenied = token.integrationDenied === true;
      if (token.integrationDenied) {
        Reflect.deleteProperty(session, "user");
        return session;
      }
      if (session.user) {
        session.user.id = token.sub ?? "";
        session.user.role = (token.role as "USER" | "ADMIN") ?? "USER";
        session.user.accountKind = token.accountKind;
        session.user.credentialsVersion = token.credentialsVersion;
        // TASK-055: the experience profile travels with the session the
        // same way role does (auth.ts's jwt callback sets it at sign-in).
        // Informational only — pages re-resolve it from the DB per render
        // (lib/profile-guard.ts) so an admin flip doesn't wait for a new
        // sign-in.
        session.user.profileType = (token.profileType as "ASTROLOGER" | "GENERAL") ?? "ASTROLOGER";
      }
      return session;
    },
  },
};
