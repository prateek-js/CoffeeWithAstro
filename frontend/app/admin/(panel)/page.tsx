import Link from "next/link";

import { AdminPageHeader, AdminSection } from "@/components/admin/ui";
import { ADMIN_NAV, adminSlug } from "@/lib/admin-nav";

/**
 * The admin home (Task 5 of the admin portal UI cleanup), built from the
 * single navigation list rather than a hand-kept link row — the old page
 * linked only 8 of the admin pages and drifted. One card per group except
 * Overview (whose Home item is this page's own header), each listing every
 * item of that group with its description, so a page added under
 * `app/admin/(panel)` shows up here because it is in `ADMIN_NAV`.
 *
 * Presentation only: no data fetching (the panel pages fetch their own),
 * no outer padding/max-width (the shell's `admin-content` owns that).
 */
/** Every group rendered as a home card — Overview's Home is the page header. */
const CARD_GROUPS = ADMIN_NAV.filter((group) => group.id !== "overview");

export default function AdminHomePage() {
  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title="Admin control panel"
        description="Every admin page, grouped like the sidebar."
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {CARD_GROUPS.map((group) => (
          <AdminSection
            key={group.id}
            title={group.label}
            data-testid={`admin-home-card-${group.id}`}
          >
            <ul className="flex flex-col gap-3">
              {group.items.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    data-testid={`admin-home-link-${adminSlug(item.href)}`}
                    className="group flex flex-col gap-0.5 rounded-lg p-2 transition-colors hover:bg-surface-muted"
                  >
                    <span className="font-medium text-primary underline-offset-4 group-hover:underline">
                      {item.label}
                    </span>
                    <span className="text-sm text-foreground/70">
                      {item.description}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </AdminSection>
        ))}
      </div>
    </div>
  );
}
