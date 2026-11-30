import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { ReactNode } from "react";

import { auth } from "@/auth";
import { AdminShell } from "@/components/admin/shell/AdminShell";
import {
  ADMIN_UI_COOKIE_NAME,
  getAdminUiSessionCookie,
  isAdminUiSessionValid,
} from "@/lib/admin-auth";

/**
 * Server action: clears the admin-UI password session (Task 44) without
 * touching the Google-OAuth session, then refreshes so the redirect in the
 * layout guard takes effect on the next render.
 */
async function adminUiLogoutAction(): Promise<void> {
  "use server";
  const { cookies } = await import("next/headers");
  const store = await cookies();
  store.delete(ADMIN_UI_COOKIE_NAME);
  revalidatePath("/admin");
  redirect("/admin/login");
}

/**
 * Admin panel layout (Task 17, guard extended in Task 44, shell in Task 3
 * of the admin portal UI cleanup): role guard + the grouped sidebar shell
 * for every guarded `/admin/*` page.
 *
 * This layout lives in the `(panel)` route group so that `/admin/login`
 * (which stays directly under `app/admin/`) is NOT nested under it: the
 * guard below redirects to `/admin/login` when the admin-UI session is
 * missing, so a login page nested here would redirect to itself forever.
 * Route groups do not affect URLs — every page here still serves `/admin/*`.
 *
 * `middleware.ts` (Task 9/44) already redirects unauthenticated requests to
 * `/admin/*` to `/signin`, returns a raw 403 for authenticated non-ADMIN
 * requests, and redirects ADMIN requests without an admin-UI session to
 * `/admin/login` (login page exempt) — its matcher (`/admin/:path*`) covers
 * every route under this layout. By the time this layout renders, the
 * caller is therefore already guaranteed to be an authenticated ADMIN with
 * a valid admin-UI session.
 *
 * The checks below are a defense-in-depth mirror of the exact same
 * `auth()` + `redirect()` guard every `app/dashboard/**\/page.tsx` already
 * repeats on top of identical middleware coverage for `/dashboard/*` (see
 * e.g. `app/dashboard/page.tsx`) — this is not a new pattern invented for
 * `/admin`, just the same established server-side idiom applied once at
 * the layout level instead of per-page.
 *
 * Navigation lives in the client `AdminShell` (grouped sidebar from
 * `@/lib/admin-nav`, phone drawer, opaque content surface); the logout
 * server action stays here — it needs `next/headers` — and is passed down.
 */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const session = await auth();

  if (!session?.user?.id) {
    redirect("/signin");
  }

  if (session.user.role !== "ADMIN") {
    redirect("/dashboard");
  }

  const adminUiCookie = await getAdminUiSessionCookie();
  if (!(await isAdminUiSessionValid(adminUiCookie))) {
    redirect("/admin/login");
  }

  return (
    <AdminShell logoutAction={adminUiLogoutAction}>{children}</AdminShell>
  );
}
