import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import { auth } from "@/auth";

const NAV_LINKS = [
  { href: "/admin/condition-types", label: "Condition Types" },
  { href: "/admin/categories", label: "Categories" },
  { href: "/admin/rules", label: "All Rules" },
  { href: "/admin/users", label: "Users" },
  { href: "/admin/verify", label: "Rule Verification" },
  { href: "/admin/deployment", label: "Deployment Hub" },
];

/**
 * Admin section layout (Task 17): role guard + sidebar nav.
 *
 * `middleware.ts` (Task 9) already redirects unauthenticated requests to
 * `/admin/*` to `/signin` and returns a raw 403 for authenticated
 * non-ADMIN requests — its matcher (`/admin/:path*`) covers every route
 * under this layout. By the time this layout renders, the caller is
 * therefore already guaranteed to be an authenticated ADMIN.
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

  return (
    <div className="flex min-h-screen">
      <aside className="w-56 shrink-0 border-r border-black/10 p-6 dark:border-white/15">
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
