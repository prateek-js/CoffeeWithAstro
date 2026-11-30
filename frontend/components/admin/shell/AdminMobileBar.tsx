"use client";

import Link from "next/link";
import type { RefObject } from "react";

export interface AdminMobileBarProps {
  /** Whether the drawer is open — mirrored onto the button's aria-expanded. */
  drawerOpen: boolean;
  /** Opens the drawer. */
  onOpen: () => void;
  /** Ref to the menu button, so the drawer can return focus to it. */
  menuButtonRef: RefObject<HTMLButtonElement | null>;
}

/**
 * The phone top bar (`md:hidden`): the admin title and the menu button
 * that opens the navigation drawer (Task 3 of the admin portal UI
 * cleanup). The button lives outside the drawer so focus can return to it
 * when the drawer closes.
 */
export function AdminMobileBar({
  drawerOpen,
  onOpen,
  menuButtonRef,
}: AdminMobileBarProps) {
  return (
    <>
      <div
        className="fixed inset-x-0 top-0 z-40 flex items-center justify-between border-b border-border bg-background px-4 py-3 md:hidden"
        data-testid="admin-mobile-bar"
      >
        <Link href="/admin" className="text-sm font-semibold text-foreground">
          Admin
        </Link>
        <button
          ref={menuButtonRef}
          type="button"
          data-testid="admin-mobile-menu-button"
          aria-expanded={drawerOpen}
          aria-controls="admin-mobile-drawer"
          onClick={onOpen}
          className="rounded border border-border bg-surface px-3 py-1.5 text-sm text-foreground hover:bg-surface-muted md:hidden"
        >
          Menu
        </button>
      </div>
      {/* Spacer so page content clears the fixed bar at phone widths. */}
      <div className="h-[3.25rem] shrink-0 md:hidden" aria-hidden="true" />
    </>
  );
}
