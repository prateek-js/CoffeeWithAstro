import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import Credentials from "next-auth/providers/credentials";
import { PrismaAdapter } from "@auth/prisma-adapter";

import { authConfig } from "@/auth.config";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@/app/generated/prisma/client";
import { DEFAULT_SIGNUP_PROFILE, LEGACY_PROFILE } from "@/lib/user-profile";
import { verifyIntegrationCredentials } from "@/lib/integration-accounts";
import { trustedIntegrationNetworkKey } from "@/lib/integration-login-throttle";

/**
 * Case-insensitive match against `ADMIN_EMAIL` -- Google account emails can
 * vary in case, and a strict `===` comparison would be an easy
 * misconfiguration trap for the single-admin bootstrap flow.
 */
function isAdminEmail(email: string | null | undefined): boolean {
  const adminEmail = process.env.ADMIN_EMAIL;
  if (!email || !adminEmail) return false;
  return email.toLowerCase() === adminEmail.toLowerCase();
}

/**
 * Full Auth.js v5 config (Node runtime only).
 *
 * Wires the Prisma adapter for Google OAuth account/user persistence and
 * implements the admin-seeding rule: if a user's email matches
 * `ADMIN_EMAIL`, their role is promoted to ADMIN in the database.
 *
 * Admin-seeding is split across two hooks because of Auth.js v5's callback
 * ordering: for a brand-new sign-up, the `signIn` callback runs *before* the
 * Prisma adapter creates the User row (see `@auth/core`'s callback flow --
 * `getUserByAccount` finds nothing, `signIn` callback runs, then
 * `handleLoginOrRegister` performs the adapter's actual `createUser` write).
 * Updating a not-yet-existing row throws `PrismaClientKnownRequestError`
 * (P2025), which Auth.js wraps into `AccessDenied`, permanently aborting the
 * admin's very first sign-in (the row is never created, so retries hit the
 * identical failure).
 *
 * - `events.createUser` fires *after* the adapter has created the row, so
 *   `user.id` is guaranteed to exist in Postgres -- this is what promotes a
 *   brand-new ADMIN_EMAIL sign-up to ADMIN.
 * - The `signIn` callback below still promotes *existing* users (e.g. a
 *   user who signed in before `ADMIN_EMAIL` was configured, or whose role
 *   was manually reset), guarded with a try/catch so a not-found update
 *   (P2025) can never throw and abort sign-in.
 * - The `jwt` callback re-reads the user's role from the database whenever
 *   a `user` object is present (i.e. at sign-in) so that either seeding
 *   path above is reflected in the session JWT on the very first sign-in.
 *
 * Subscription auto-creation (Task 20, plan.md acceptance criterion): the
 * `events.signIn` hook below upserts a `Subscription(tier: "FREE")` row for
 * the signed-in user if one doesn't already exist. `events.signIn` (unlike
 * the `signIn` *callback* above) fires after Auth.js's whole sign-in flow
 * completes — including the adapter's `createUser` write for a brand-new
 * signup — so `user.id` is guaranteed to be a real, persisted row on every
 * invocation, for both first-time and returning users. Using `upsert` makes
 * this correct and idempotent for both cases without needing to special-case
 * "new" vs. "existing" the way the admin-seeding logic above has to.
 */
export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  secret:
    process.env.AUTH_SECRET ||
    process.env.NEXTAUTH_SECRET ||
    authConfig.secret ||
    "coffeewithastro-jwt-auth-secret-32-chars-minimum-length",
  adapter: PrismaAdapter(prisma),
  providers: [
    Google,
    Credentials({
      credentials: {
        login: { label: "Integration username", type: "text" },
        password: { label: "Integration password", type: "password" },
      },
      async authorize(credentials, request?: Request) {
        if (typeof credentials?.login !== "string" || typeof credentials?.password !== "string") {
          return null;
        }
        const verified = await verifyIntegrationCredentials(
          credentials.login,
          credentials.password,
          { networkKey: trustedIntegrationNetworkKey(request) },
        );
        if (!verified) return null;

        return {
          id: verified.id,
          role: "USER" as const,
          accountKind: "INTEGRATION" as const,
          credentialsVersion: verified.credentialsVersion,
        };
      },
    }),
  ],
  events: {
    async createUser({ user }) {
      if (!user.id) return;
      // TASK-055: new accounts join with the GENERAL (plain-language)
      // experience; an ASTROLOGER profile is granted afterwards via the
      // admin panel. The admin keeps that path too — being ADMIN is about
      // access, not about which dashboard renders.
      await prisma.user.update({
        where: { id: user.id },
        data: { profileType: DEFAULT_SIGNUP_PROFILE },
      });
      if (isAdminEmail(user.email)) {
        await prisma.user.update({
          where: { id: user.id },
          data: { role: "ADMIN" },
        });
      }
    },
    async signIn({ user }) {
      if (!user.id) return;
      const isAdmin = Boolean(isAdminEmail(user.email));
      const dbUser = await prisma.user.findUnique({ where: { id: user.id } });
      const isIntegration =
        user.accountKind === "INTEGRATION" || dbUser?.accountKind === "INTEGRATION";
      const isEffectiveAdmin = !isIntegration && (isAdmin || dbUser?.role === "ADMIN");

      await prisma.subscription.upsert({
        where: { userId: user.id },
        create: {
          userId: user.id,
          tier: isIntegration || isEffectiveAdmin ? "PREMIUM" : "FREE",
        },
        update: !isIntegration && isEffectiveAdmin ? { tier: "PREMIUM" } : {},
      });
    },
  },
  callbacks: {
    ...authConfig.callbacks,
    async signIn({ user, account }) {
      const isIntegration = user.accountKind === "INTEGRATION";
      if (isIntegration && account?.provider !== "credentials") {
        return false;
      }
      if (!isIntegration && user.email && isAdminEmail(user.email)) {
        try {
          await prisma.user.update({
            where: { email: user.email },
            data: { role: "ADMIN" },
          });
        } catch (error) {
          const isNotFound =
            error instanceof Prisma.PrismaClientKnownRequestError &&
            error.code === "P2025";
          if (!isNotFound) {
            throw error;
          }
          // Brand-new sign-up: the User row doesn't exist yet at this point
          // in the callback flow. `events.createUser` promotes it to ADMIN
          // once the adapter creates the row, so this is expected and safe
          // to swallow.
        }
      }
      return true;
    },
    async jwt({ token, user }) {
      const isIntegration =
        user?.accountKind === "INTEGRATION" || token.accountKind === "INTEGRATION";
      if (user?.id || isIntegration) {
        const userId = user?.id ?? token.sub;
        const dbUser = userId
          ? await prisma.user.findUnique({
              where: { id: userId },
              select: {
                role: true,
                profileType: true,
                accountKind: true,
                disabledAt: true,
                credentialsVersion: true,
              },
            })
          : null;

        if (userId) token.sub = userId;
        if (isIntegration) {
          if (user?.accountKind === "INTEGRATION") {
            token.credentialsVersion = user.credentialsVersion;
          }
          token.accountKind = "INTEGRATION";
          token.role = "USER";
          token.profileType = dbUser?.profileType ?? LEGACY_PROFILE;
          token.integrationDenied =
            !dbUser ||
            dbUser.accountKind !== "INTEGRATION" ||
            dbUser.disabledAt !== null ||
            typeof token.credentialsVersion !== "number" ||
            dbUser.credentialsVersion !== token.credentialsVersion;
        } else if (user?.id) {
          token.role = dbUser?.role ?? "USER";
          // TASK-055: carry the experience profile in the JWT the same way
          // role travels. Informational — dashboard pages re-read the row
          // per render so an admin flip applies without a new sign-in.
          token.profileType = dbUser?.profileType ?? LEGACY_PROFILE;
        }
      }
      return token;
    },
  },
});
