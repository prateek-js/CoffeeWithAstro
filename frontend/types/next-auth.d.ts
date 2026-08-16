/**
 * Module augmentation for Auth.js v5 types.
 *
 * Adds `role` (and a non-optional `id`) to the session user and JWT payload
 * so that `session.user.role` / `token.role` type-check throughout the app.
 */
import type { DefaultSession } from "next-auth";
import type { Role } from "@/app/generated/prisma/client";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      role: Role;
    } & DefaultSession["user"];
  }

  interface User {
    role?: Role;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    role?: Role;
  }
}

// `next-auth/jwt` re-exports its `JWT` interface from `@auth/core/jwt` via
// `export *`, which TypeScript's declaration merging does not follow through
// for augmentation purposes. Augmenting the underlying module directly
// ensures `token.role` type-checks wherever the callback types originate
// from `@auth/core`.
declare module "@auth/core/jwt" {
  interface JWT {
    role?: Role;
  }
}
