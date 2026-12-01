"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";

import { AdminMobileBar } from "./AdminMobileBar";
import { AdminSidebar } from "./AdminSidebar";

export interface AdminShellProps {
  /** The layout's logout server action, submitted by the sidebar footer. */
  logoutAction: () => Promise<void>;
  children: ReactNode;
}

function focusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>(
      // Form controls are part of the Tab cycle: without them the trap's
      // wrap-around would skip any input/select/textarea in the drawer
      // (a11y review follow-up).
      "a[href], button:not([disabled]), [tabindex]:not([tabindex=\"-1\"]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])",
    ),
  );
}

/** The sidebar footer: logout (via the layout's server action) and the link back. */
function ShellFooter({ logoutAction }: { logoutAction: () => Promise<void> }) {
  return (
    <div className="border-t border-border px-3 py-4">
      <form action={logoutAction}>
        <button
          type="submit"
          data-testid="admin-logout"
          className="block rounded px-3 py-1.5 text-xs text-foreground/60 hover:bg-surface-muted hover:text-foreground"
        >
          Log out of admin
        </button>
      </form>
      <Link
        href="/dashboard"
        data-testid="admin-back-to-dashboard"
        className="mt-2 block rounded px-3 py-1.5 text-xs text-foreground/60 hover:bg-surface-muted hover:text-foreground"
      >
        Back to dashboard
      </Link>
    </div>
  );
}

/**
 * The admin panel's chrome (Task 3 of the admin portal UI cleanup): the
 * grouped desktop sidebar (`hidden md:flex`), a phone bar whose menu
 * button opens a modal drawer (`md:hidden`), and the opaque content
 * surface (`bg-background`) that keeps the animated sky from showing
 * behind admin data.
 *
 * Guards and the logout server action stay in the server layout — this
 * component only presents navigation; `logoutAction` arrives as a prop and
 * is submitted through a plain form action.
 */
export function AdminShell({ logoutAction, children }: AdminShellProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);

  const closeDrawer = useCallback((returnFocus: boolean) => {
    setDrawerOpen(false);
    if (returnFocus) {
      menuButtonRef.current?.focus();
    }
  }, []);

  // Close on route change (usePathname is the only route-change signal a
  // client shell gets) and return focus to the menu button.
  const pathname = usePathname();
  const previousPathname = useRef(pathname);
  useEffect(() => {
    if (previousPathname.current !== pathname && drawerOpen) {
      closeDrawer(true);
    }
    previousPathname.current = pathname;
  }, [pathname, drawerOpen, closeDrawer]);

  // While open: lock the page behind the drawer so it cannot scroll
  // (restoring whatever overflow value the body had before), and Escape
  // closes and returns focus; Tab cycles inside the drawer (a simple
  // focus trap).
  useEffect(() => {
    if (!drawerOpen) {
      return;
    }
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [drawerOpen]);

  useEffect(() => {
    if (!drawerOpen) {
      return;
    }
    const drawer = drawerRef.current;
    if (drawer === null) {
      return;
    }
    drawer.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (drawerRef.current === null) {
        return;
      }
      if (event.key === "Escape") {
        closeDrawer(true);
        return;
      }
      if (event.key !== "Tab") {
        return;
      }
      const focusables = focusableElements(drawerRef.current);
      if (focusables.length === 0) {
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;
      if (event.shiftKey) {
        if (active === first || !drawerRef.current?.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last || !drawerRef.current?.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen, closeDrawer]);

  return (
    <div className="relative z-10 flex min-h-screen">
      {/* Keyboard skip link (a11y review follow-up): visually hidden until
          focused, then the first focusable element in the shell so keyboard
          users can jump past the ~20 sidebar links to the content. The
          content target is focusable via `tabIndex={-1}` so focus (and
          therefore the subsequent Tab press) lands on the content area.
          `sr-only focus:not-sr-only` follows the `sr-only` convention
          PageLoading uses for its visually-hidden loading label. */}
      <a
        href="#admin-content"
        data-testid="admin-skip-link"
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:border focus:border-primary focus:bg-surface focus:px-3 focus:py-2 focus:text-sm focus:text-foreground"
      >
        Skip to content
      </a>

      <aside
        className="hidden w-60 shrink-0 flex-col border-r border-border bg-surface md:flex"
        data-testid="admin-sidebar"
      >
        <p className="px-6 pb-2 pt-5 text-sm font-semibold uppercase tracking-wide text-foreground/60">
          Admin
        </p>
        <AdminSidebar />
        <ShellFooter logoutAction={logoutAction} />
      </aside>

      <AdminMobileBar
        drawerOpen={drawerOpen}
        onOpen={() => setDrawerOpen(true)}
        menuButtonRef={menuButtonRef}
      />

      {drawerOpen ? (
        <div className="fixed inset-0 z-50 md:hidden">
          <div
            className="absolute inset-0 bg-background/80"
            aria-hidden="true"
            onClick={() => closeDrawer(true)}
          />
          <div
            ref={drawerRef}
            id="admin-mobile-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Admin"
            data-testid="admin-mobile-drawer"
            tabIndex={-1}
            className="absolute inset-y-0 left-0 flex w-60 flex-col border-r border-border bg-surface"
          >
            <p className="px-6 pb-2 pt-5 text-sm font-semibold uppercase tracking-wide text-foreground/60">
              Admin
            </p>
            <AdminSidebar onNavigate={() => closeDrawer(true)} />
            <ShellFooter logoutAction={logoutAction} />
          </div>
        </div>
      ) : null}

      <main className="min-w-0 flex-1">
        {/* pt-16 keeps page content below the fixed phone bar (~59px tall)
            at phone widths; md:p-8 takes over once the bar is hidden. */}
        <div
          id="admin-content"
          tabIndex={-1}
          className="bg-background p-4 pt-16 md:p-8"
          data-testid="admin-content"
        >
          {children}
        </div>
      </main>
    </div>
  );
}
