"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import {
  ADMIN_NAV,
  activeNavItem,
  activeNavGroup,
  adminSlug,
} from "@/lib/admin-nav";

export interface AdminSidebarProps {
  /** Called when a nav link is clicked — the drawer uses it to close. */
  onNavigate?: () => void;
}

function navLinkClass(active: boolean): string {
  return active
    ? "block border-l-2 border-primary bg-primary/10 px-3 py-2 text-sm font-medium text-primary"
    : "block border-l-2 border-transparent px-3 py-2 text-sm text-foreground/75 hover:bg-surface-muted hover:text-foreground";
}

/**
 * The grouped admin navigation, shared by the desktop sidebar and the
 * phone drawer (Task 3 of the admin portal UI cleanup). Everything comes
 * from `@/lib/admin-nav` — the single list Task 2 built — so the sidebar,
 * the drawer and the admin home page can never drift apart.
 */
export function AdminSidebar({ onNavigate }: AdminSidebarProps) {
  const pathname = usePathname();
  const activeItem = activeNavItem(pathname);
  const activeGroup = activeNavGroup(pathname);

  return (
    <nav
      aria-label="Admin"
      data-testid="admin-nav"
      className="flex-1 overflow-y-auto px-3 py-4"
    >
      {ADMIN_NAV.map((group) => {
        const groupActive = activeGroup?.id === group.id;
        return (
          <div key={group.id} className="mb-5 last:mb-0">
            <p
              data-testid="admin-nav-group-label"
              className={`mb-1 px-3 text-xs font-semibold uppercase tracking-wider ${
                groupActive ? "text-primary" : "text-foreground/50"
              }`}
            >
              {group.label}
            </p>
            <ul>
              {group.items.map((item) => {
                const active = activeItem?.href === item.href;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      data-testid={`admin-nav-link-${adminSlug(item.href) || "home"}`}
                      className={navLinkClass(active)}
                      onClick={() => onNavigate?.()}
                    >
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}
