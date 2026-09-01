"use client";

import { useSession } from "next-auth/react";

import { FIDELITY_LABELS, FIDELITY_LEVELS, useFidelity, type Fidelity } from "@/lib/fidelity-provider";

/**
 * Studio-chrome fidelity toggle (plan.md Task 37).
 *
 * Offers the 3 fidelity levels (lo-fi / mid-fi / hi-fi) as a button group,
 * mirroring `ThemeSwitcher`'s visual grammar (aria-pressed buttons, token-
 * backed active state). The rendering treatment itself is pure CSS keyed
 * off the `data-fidelity` attribute `FidelityProvider` sets on `<html>` —
 * this component only flips the state.
 *
 * RENDER GATING: this component returns `null` unless the current session
 * user's role is `ADMIN` — the same client-side `useSession()` +
 * `session.user.role` pattern the dashboard page uses for its admin-only
 * panel. That's a genuine gate (not just visual hiding): while loading or
 * for non-admins the component renders nothing at all and never mounts the
 * toggle UI, so a non-admin authenticated user never sees or interacts
 * with it. (`FidelityProvider` itself is mounted unconditionally in the
 * dashboard layout because it's inert at its "hi-fi" default — a visitor
 * with no way to change fidelity always sees the production rendering.)
 */
export function FidelityToggle() {
  const { data: session, status } = useSession();
  const { fidelity, setFidelity } = useFidelity();

  if (status !== "authenticated" || session?.user?.role !== "ADMIN") {
    return null;
  }

  return (
    <div role="group" aria-label="Fidelity mode" className="flex items-center gap-2">
      {FIDELITY_LEVELS.map((level: Fidelity) => {
        const isActive = level === fidelity;
        return (
          <button
            key={level}
            type="button"
            aria-pressed={isActive}
            onClick={() => setFidelity(level)}
            className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
              isActive
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-surface text-foreground/80"
            }`}
          >
            {FIDELITY_LABELS[level]}
          </button>
        );
      })}
    </div>
  );
}
