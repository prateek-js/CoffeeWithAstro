import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { ReactNode } from "react";

import { auth } from "@/auth";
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

const NAV_LINKS = [
  { href: "/admin/condition-types", label: "Condition Types" },
  { href: "/admin/categories", label: "Categories" },
  { href: "/admin/rules", label: "All Rules" },
  { href: "/admin/users", label: "Users" },
  { href: "/admin/integrations", label: "Integrations" },
  { href: "/admin/subscription-plans", label: "Subscription Plans" },
  { href: "/admin/credit-packs", label: "Credit Packs" },
  { href: "/admin/consultation-packages", label: "Consultations" },
  { href: "/admin/discount-codes", label: "Discount Codes" },
  { href: "/admin/settings", label: "Settings" },
  { href: "/admin/feature-flags", label: "Feature Flags" },
  { href: "/admin/three-d-chart", label: "3D Chart Pricing" },
  { href: "/admin/transit-timeline", label: "Transit Timeline Pricing" },
  { href: "/admin/verify", label: "Rule Verification" },
  { href: "/admin/deployment", label: "Deployment Hub" },
];

/**
 * Admin panel layout (Task 17, guard extended in Task 44): role guard +
 * sidebar nav for every guarded `/admin/*` page.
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
    <div className="relative z-10 flex min-h-screen">
      <aside className="w-56 shrink-0 border-r border-border p-6">
        <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-foreground/60">
          Admin
        </h2>
        <nav className="flex flex-col gap-2">
          {NAV_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="text-sm underline-offset-4 hover:underline"
            >
              {link.label}
            </Link>
          ))}
        </nav>
        <form action={adminUiLogoutAction} className="mt-4">
          <button
            type="submit"
            className="text-xs text-foreground/60 underline-offset-4 hover:underline"
          >
            Log out of admin
          </button>
        </form>
        <Link
          href="/dashboard"
          className="mt-8 block text-xs text-foreground/60 underline-offset-4 hover:underline"
        >
          Back to dashboard
        </Link>
      </aside>
      <main className="flex-1 p-8">{children}</main>
    </div>
  );
}
