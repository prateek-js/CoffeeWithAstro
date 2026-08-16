import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { PrismaAdapter } from "@auth/prisma-adapter";

import { authConfig } from "@/auth.config";
import { prisma } from "@/lib/prisma";

/**
 * Full Auth.js v5 config (Node runtime only).
 *
 * Wires the Prisma adapter for Google OAuth account/user persistence and
 * implements the admin-seeding rule: on sign-in, if the user's email matches
 * `ADMIN_EMAIL`, their role is promoted to ADMIN in the database. The `jwt`
 * callback re-reads the user's role from the database whenever a `user`
 * object is present (i.e. at sign-in) so that the freshly-seeded ADMIN role
 * is reflected in the session JWT on the very first sign-in, not just on
 * subsequent ones.
 */
export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  adapter: PrismaAdapter(prisma),
  providers: [Google],
  callbacks: {
    ...authConfig.callbacks,
    async signIn({ user }) {
      if (user.email && user.email === process.env.ADMIN_EMAIL) {
        await prisma.user.update({
          where: { email: user.email },
          data: { role: "ADMIN" },
        });
      }
      return true;
    },
    async jwt({ token, user }) {
      if (user?.id) {
        const dbUser = await prisma.user.findUnique({
          where: { id: user.id },
        });
        token.sub = user.id;
        token.role = dbUser?.role ?? "USER";
      }
      return token;
    },
  },
});
