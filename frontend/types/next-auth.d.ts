/**
 * Module augmentation for Auth.js v5 types.
 *
 * Adds `role` (and a non-optional `id`) to the session user and JWT payload
 * so that `session.user.role` / `token.role` type-check throughout the app.
 * TASK-055 adds `profileType` the same way — the user's experience profile
 * (ASTROLOGER | GENERAL). Unlike `role`, the profile is informational only:
 * server pages resolve it fresh from the DB per render (lib/profile-guard.ts)
 * so an admin's live flip takes effect without a new sign-in. The claim
 * exists so mobile and API surfaces can read the profile from the session
 * without a Prisma round-trip.
 */
import type { DefaultSession } from "next-auth";
import type { AccountKind, Role, UserProfile } from "@/app/generated/prisma/client";

declare module "next-auth" {
  interface Session {
    integrationDenied?: boolean;
    user: {
      id: string;
      role: Role;
      profileType: UserProfile;
      accountKind?: AccountKind;
      credentialsVersion?: number;
    } & DefaultSession["user"];
  }

  interface User {
    role?: Role;
    profileType?: UserProfile;
    accountKind?: AccountKind;
    credentialsVersion?: number;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    role?: Role;
    integrationDenied?: boolean;
    profileType?: UserProfile;
    accountKind?: AccountKind;
    credentialsVersion?: number;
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
    integrationDenied?: boolean;
    profileType?: UserProfile;
    accountKind?: AccountKind;
    credentialsVersion?: number;
  }
}
