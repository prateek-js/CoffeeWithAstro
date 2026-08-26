"use client";

import { useState } from "react";
import { useSession } from "next-auth/react";

import { THEMES, THEME_NAMES, type ThemeName } from "@/lib/design-tokens";
import { useTheme } from "@/lib/theme-provider";

/**
 * Dashboard-nav theme switcher (plan.md Task 25).
 *
 * "chrome" naming/placement mirrors the plan's own vocabulary for this
 * component ("studio chrome" — theme switcher, fidelity toggle, Spec
 * Inspector, etc., see the Chunk G intro in plan.md) and gives future
 * Chunk G tasks (Task 27+) a home for the other chrome components without
 * cluttering `components/subscription/` or `components/rules/`.
 *
 * Renders all 4 `THEME_NAMES` as buttons. Selecting one:
 *   1. Updates `ThemeProvider`'s state immediately (optimistic — the whole
 *      page re-themes before any network round-trip completes).
 *   2. If the visitor is authenticated (per `useSession`, same convention
 *      as `components/rules/RulesList.tsx`), fires `PATCH
 *      /api/preferences/theme` to persist the choice server-side. `fetch`
 *      only rejects on network-level failure — it resolves normally for
 *      4xx/5xx responses too — so the response's `ok`/`status` is checked
 *      explicitly. On any failure (network error, 401 session expiry
 *      mid-session, 400, 500, ...) the optimistic update is rolled back to
 *      the previously-active theme and the failure is logged, so the UI
 *      never keeps showing a theme that wasn't actually persisted.
 *   3. Unauthenticated visitors skip the PATCH entirely — `ThemeProvider`
 *      already persists their choice to `localStorage` on every change,
 *      satisfying the plan's "unauthenticated visitors fall back to
 *      localStorage only" acceptance criterion.
 */
export function ThemeSwitcher() {
  const { theme, setTheme } = useTheme();
  const { status } = useSession();
  const [pendingTheme, setPendingTheme] = useState<ThemeName | null>(null);

  async function handleSelect(next: ThemeName) {
    if (next === theme) return;

    const previous = theme;
    setTheme(next);

    if (status !== "authenticated") {
      return;
    }

    setPendingTheme(next);
    try {
      const response = await fetch("/api/preferences/theme", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ theme: next }),
      });

      if (!response.ok) {
        console.error(
          `Failed to persist theme preference (status ${response.status}); reverting to "${previous}".`,
        );
        setTheme(previous);
      }
    } catch (error) {
      // Network-level failure (offline, DNS, ...) — `fetch` itself never
      // resolves in this case, so it never reaches the `response.ok` check
      // above. Roll back the same way so the UI honestly reflects what's
      // actually persisted server-side.
      console.error(
        `Failed to persist theme preference; reverting to "${previous}".`,
        error,
      );
      setTheme(previous);
    } finally {
      setPendingTheme(null);
    }
  }

  return (
    <div role="group" aria-label="Theme" className="flex items-center gap-2">
      {THEME_NAMES.map((name) => {
        const isActive = name === theme;
        const isPending = name === pendingTheme;
        return (
          <button
            key={name}
            type="button"
            aria-pressed={isActive}
            disabled={isPending}
            onClick={() => handleSelect(name)}
            className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
              isActive
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-surface text-foreground/80"
            }`}
          >
            {THEMES[name].label}
          </button>
        );
      })}
    </div>
  );
}
