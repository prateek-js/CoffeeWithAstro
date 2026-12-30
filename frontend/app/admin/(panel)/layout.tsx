import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { ReactNode } from "react";

import { getOperatorPrincipal } from "@/lib/operator-auth";

/** Clears only the admin-UI credential, never the ordinary Google session. */
async function adminUiLogoutAction(): Promise<void> {
  "use server";
  const { cookies } = await import("next/headers");
  const store = await cookies();
  const { ADMIN_UI_COOKIE_NAME } = await import("@/lib/admin-auth");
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
  { href: "/admin/operators", label: "Operators" },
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
 * Server authorization for every protected (panel) route.
 *
 * Legacy Google + shared admin-UI bootstrap is resolved inside the same
 * principal helper as managed operators. Managed operators also require
 * current DB role, type, disabled and credentials-version state. /admin/login
 * stays outside this route group so standalone login never redirects to itself.
 */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const access = await getOperatorPrincipal();
  if (access.status === "unauthenticated") {
    redirect("/admin/login");
  }
  if (access.status === "forbidden") {
    redirect("/dashboard");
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
